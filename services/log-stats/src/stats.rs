use serde::Serialize;
use serde_json::{Map, Value};
use std::collections::{BTreeMap, HashMap};

pub const MAX_PENDING: usize = 10_000;
pub const MAX_PAGES: usize = 100;
pub const OTHER: &str = "(other)";

#[derive(Debug, Clone, PartialEq)]
pub struct Completed {
    pub method: String,
    pub path: String,
    pub status: u16,
    pub ms: f64,
}

#[derive(Debug, PartialEq, Serialize)]
pub struct Snapshot {
    pub started_at: u64,
    pub lines: u64,
    pub unparsed: u64,
    pub error_lines: u64,
    pub unmatched: u64,
    pub pages: Vec<Page>,
}

#[derive(Debug, PartialEq, Serialize)]
pub struct Page {
    pub method: String,
    pub path: String,
    pub requests: u64,
    pub errors: u64,
    pub slow: u64,
    pub avg_ms: f64,
    pub max_ms: f64,
    pub status: BTreeMap<String, u64>,
}

#[derive(Default)]
struct Counts {
    requests: u64,
    errors: u64,
    slow: u64,
    total_ms: f64,
    max_ms: f64,
    status: BTreeMap<String, u64>,
}

struct Waiting {
    seq: u64,
    method: String,
    path: String,
}

pub struct Stats {
    slow_ms: f64,
    started_at: u64,
    lines: u64,
    unparsed: u64,
    error_lines: u64,
    unmatched: u64,
    waiting: HashMap<String, Waiting>,
    order: BTreeMap<u64, String>,
    next_seq: u64,
    pages: HashMap<(String, String), Counts>,
}

impl Stats {
    pub fn new(slow_ms: f64, started_at: u64) -> Self {
        Stats {
            slow_ms,
            started_at,
            lines: 0,
            unparsed: 0,
            error_lines: 0,
            unmatched: 0,
            waiting: HashMap::new(),
            order: BTreeMap::new(),
            next_seq: 0,
            pages: HashMap::new(),
        }
    }

    pub fn record(&mut self, line: &[u8]) -> Option<Completed> {
        self.lines += 1;
        let Ok(Value::Object(obj)) = serde_json::from_slice::<Value>(line) else {
            self.unparsed += 1;
            return None;
        };
        if obj
            .get("level")
            .and_then(Value::as_u64)
            .is_some_and(|level| level >= 50)
        {
            self.error_lines += 1;
        }
        let key = request_key(&obj)?;
        match obj.get("msg").and_then(Value::as_str) {
            Some("incoming request") => {
                let req = obj.get("req")?;
                let method = req.get("method")?.as_str()?;
                let url = req.get("url")?.as_str()?;
                let path = url.split('?').next().unwrap_or(url);
                self.wait(key, method.to_string(), path.to_string());
                None
            }
            Some("request completed") => {
                let status = u16::try_from(obj.get("res")?.get("statusCode")?.as_u64()?).ok()?;
                let ms = obj.get("responseTime")?.as_f64()?;
                let Some(waiting) = self.take(&key) else {
                    self.unmatched += 1;
                    return None;
                };
                self.count(&waiting.method, &waiting.path, status, ms);
                Some(Completed {
                    method: waiting.method,
                    path: waiting.path,
                    status,
                    ms,
                })
            }
            _ => None,
        }
    }

    pub fn snapshot(&self) -> Snapshot {
        let mut pages: Vec<Page> = self
            .pages
            .iter()
            .map(|((method, path), c)| Page {
                method: method.clone(),
                path: path.clone(),
                requests: c.requests,
                errors: c.errors,
                slow: c.slow,
                avg_ms: round2(c.total_ms / c.requests as f64),
                max_ms: round2(c.max_ms),
                status: c.status.clone(),
            })
            .collect();
        pages.sort_by(|a, b| {
            b.requests
                .cmp(&a.requests)
                .then_with(|| a.method.cmp(&b.method))
                .then_with(|| a.path.cmp(&b.path))
        });
        Snapshot {
            started_at: self.started_at,
            lines: self.lines,
            unparsed: self.unparsed,
            error_lines: self.error_lines,
            unmatched: self.unmatched,
            pages,
        }
    }

    fn wait(&mut self, key: String, method: String, path: String) {
        if let Some(old) = self.waiting.remove(&key) {
            self.order.remove(&old.seq);
        }
        let seq = self.next_seq;
        self.next_seq += 1;
        self.order.insert(seq, key.clone());
        self.waiting.insert(key, Waiting { seq, method, path });
        while self.waiting.len() > MAX_PENDING {
            let Some((_, oldest)) = self.order.pop_first() else {
                break;
            };
            self.waiting.remove(&oldest);
        }
    }

    fn take(&mut self, key: &str) -> Option<Waiting> {
        let waiting = self.waiting.remove(key)?;
        self.order.remove(&waiting.seq);
        Some(waiting)
    }

    fn count(&mut self, method: &str, path: &str, status: u16, ms: f64) {
        let mut page = (method.to_string(), path.to_string());
        if !self.pages.contains_key(&page) && self.pages.len() >= MAX_PAGES {
            page.1 = OTHER.to_string();
        }
        let c = self.pages.entry(page).or_default();
        c.requests += 1;
        if status >= 500 {
            c.errors += 1;
        }
        if ms >= self.slow_ms {
            c.slow += 1;
        }
        c.total_ms += ms;
        c.max_ms = c.max_ms.max(ms);
        *c.status.entry(status.to_string()).or_insert(0) += 1;
    }
}

fn request_key(obj: &Map<String, Value>) -> Option<String> {
    let req_id = obj.get("reqId")?.as_str().filter(|id| !id.is_empty())?;
    let hostname = match obj.get("hostname") {
        None | Some(Value::Null) => "",
        Some(Value::String(hostname)) => hostname,
        Some(_) => return None,
    };
    let pid = match obj.get("pid") {
        None | Some(Value::Null) => String::new(),
        Some(pid) => pid.as_u64()?.to_string(),
    };
    Some(format!("{hostname}:{pid}:{req_id}"))
}

fn round2(value: f64) -> f64 {
    (value * 100.0).round() / 100.0
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    const INCOMING: &str = r#"{"level":30,"time":1796079093600,"pid":90112,"hostname":"host","reqId":"req-1","req":{"method":"GET","url":"/home?x=1"},"msg":"incoming request"}"#;
    const COMPLETED: &str = r#"{"level":30,"time":1796079093629,"pid":90112,"hostname":"host","reqId":"req-1","res":{"statusCode":200},"responseTime":1.5,"msg":"request completed"}"#;

    fn incoming(pid: u64, req_id: &str, method: &str, url: &str) -> String {
        format!(
            r#"{{"level":30,"time":1796079093600,"pid":{pid},"hostname":"host","reqId":"{req_id}","req":{{"method":"{method}","url":"{url}"}},"msg":"incoming request"}}"#
        )
    }

    fn completed(pid: u64, req_id: &str, status: u16, ms: f64) -> String {
        format!(
            r#"{{"level":30,"time":1796079093629,"pid":{pid},"hostname":"host","reqId":"{req_id}","res":{{"statusCode":{status}}},"responseTime":{ms},"msg":"request completed"}}"#
        )
    }

    fn request(s: &mut Stats, req_id: &str, url: &str, status: u16, ms: f64) -> Option<Completed> {
        s.record(incoming(1, req_id, "GET", url).as_bytes());
        s.record(completed(1, req_id, status, ms).as_bytes())
    }

    fn page<'a>(snap: &'a Snapshot, path: &str) -> &'a Page {
        snap.pages
            .iter()
            .find(|p| p.path == path)
            .unwrap_or_else(|| panic!("no page {path}"))
    }

    #[test]
    fn pairs_incoming_and_completed_lines() {
        let mut s = Stats::new(500.0, 0);

        assert_eq!(s.record(INCOMING.as_bytes()), None);
        let done = s.record(COMPLETED.as_bytes());

        assert_eq!(
            done,
            Some(Completed {
                method: "GET".into(),
                path: "/home".into(),
                status: 200,
                ms: 1.5
            })
        );
        let snap = s.snapshot();
        assert_eq!(snap.lines, 2);
        assert_eq!(
            snap.pages,
            vec![Page {
                method: "GET".into(),
                path: "/home".into(),
                requests: 1,
                errors: 0,
                slow: 0,
                avg_ms: 1.5,
                max_ms: 1.5,
                status: BTreeMap::from([("200".to_string(), 1)]),
            }]
        );
    }

    #[test]
    fn counts_server_errors() {
        let mut s = Stats::new(500.0, 0);

        request(&mut s, "req-1", "/x", 500, 1.0);
        request(&mut s, "req-2", "/x", 404, 1.0);

        let snap = s.snapshot();
        let x = page(&snap, "/x");
        assert_eq!(x.requests, 2);
        assert_eq!(x.errors, 1);
        assert_eq!(
            x.status,
            BTreeMap::from([("404".to_string(), 1), ("500".to_string(), 1)])
        );
    }

    #[test]
    fn counts_slow_requests_at_threshold() {
        let mut s = Stats::new(500.0, 0);

        request(&mut s, "req-1", "/x", 200, 499.9);
        request(&mut s, "req-2", "/x", 200, 500.0);

        let snap = s.snapshot();
        let x = page(&snap, "/x");
        assert_eq!(x.slow, 1);
        assert_eq!(x.max_ms, 500.0);
        assert_eq!(x.avg_ms, 499.95);
    }

    #[test]
    fn rounds_times_to_hundredths() {
        let mut s = Stats::new(500.0, 0);

        request(&mut s, "req-1", "/x", 200, 28.212625000000116);

        let snap = s.snapshot();
        assert_eq!(page(&snap, "/x").avg_ms, 28.21);
        assert_eq!(page(&snap, "/x").max_ms, 28.21);
    }

    #[test]
    fn counts_unparsed_lines() {
        let mut s = Stats::new(500.0, 0);

        for line in [&b"not json"[..], b"[1,2]", b"\"x\""] {
            assert_eq!(s.record(line), None);
        }

        let snap = s.snapshot();
        assert_eq!(snap.lines, 3);
        assert_eq!(snap.unparsed, 3);
        assert!(snap.pages.is_empty());
    }

    #[test]
    fn counts_unmatched_completions() {
        let mut s = Stats::new(500.0, 0);

        assert_eq!(s.record(COMPLETED.as_bytes()), None);

        let snap = s.snapshot();
        assert_eq!(snap.unmatched, 1);
        assert!(snap.pages.is_empty());
    }

    #[test]
    fn caps_distinct_pages() {
        let mut s = Stats::new(500.0, 0);

        for i in 0..100 {
            request(&mut s, &format!("req-{i}"), &format!("/p{i}"), 200, 1.0);
        }
        let done = request(&mut s, "req-100", "/p100", 200, 1.0);
        request(&mut s, "req-101", "/p101", 200, 1.0);

        assert_eq!(done.map(|c| c.path), Some("/p100".to_string()));
        let snap = s.snapshot();
        assert_eq!(snap.pages.len(), 101);
        assert_eq!(page(&snap, "(other)").requests, 2);
        assert!(
            snap.pages
                .iter()
                .all(|p| p.path != "/p100" && p.path != "/p101")
        );
    }

    #[test]
    fn caps_waiting_requests() {
        let mut s = Stats::new(500.0, 0);

        for i in 0..=10_000 {
            s.record(incoming(1, &format!("req-{i}"), "GET", "/x").as_bytes());
        }

        assert_eq!(s.record(completed(1, "req-0", 200, 1.0).as_bytes()), None);
        assert!(
            s.record(completed(1, "req-10000", 200, 1.0).as_bytes())
                .is_some()
        );
        assert_eq!(s.snapshot().unmatched, 1);
    }

    #[test]
    fn counts_error_level_lines() {
        let mut s = Stats::new(500.0, 0);

        for level in [40, 50, 60] {
            s.record(format!(r#"{{"level":{level},"msg":"something"}}"#).as_bytes());
        }

        assert_eq!(s.snapshot().error_lines, 2);
    }

    #[test]
    fn keys_include_hostname_and_pid() {
        let mut s = Stats::new(500.0, 0);

        s.record(incoming(1, "req-1", "GET", "/a").as_bytes());
        s.record(incoming(2, "req-1", "GET", "/b").as_bytes());
        let second = s.record(completed(2, "req-1", 200, 1.0).as_bytes());
        let first = s.record(completed(1, "req-1", 200, 1.0).as_bytes());

        assert_eq!(second.map(|c| c.path), Some("/b".to_string()));
        assert_eq!(first.map(|c| c.path), Some("/a".to_string()));
    }

    #[test]
    fn ignores_lines_without_request_id() {
        let mut s = Stats::new(500.0, 0);

        s.record(br#"{"level":30,"pid":1,"hostname":"host","req":{"method":"GET","url":"/a"},"msg":"incoming request"}"#);
        s.record(br#"{"level":30,"pid":1,"hostname":"host","res":{"statusCode":200},"responseTime":1,"msg":"request completed"}"#);
        s.record(br#"{"level":30,"pid":1,"hostname":"host","msg":"Server listening"}"#);

        let snap = s.snapshot();
        assert_eq!(snap.lines, 3);
        assert_eq!(snap.unparsed, 0);
        assert_eq!(snap.unmatched, 0);
        assert!(snap.pages.is_empty());
    }

    #[test]
    fn request_key_matches_the_gateway_rules() {
        let cases: [(&str, Option<&str>); 15] = [
            (
                r#"{"hostname":"h","pid":7,"reqId":"req-1"}"#,
                Some("h:7:req-1"),
            ),
            (r#"{"pid":7,"reqId":"req-1"}"#, Some(":7:req-1")),
            (r#"{"hostname":"h","reqId":"req-1"}"#, Some("h::req-1")),
            (
                r#"{"hostname":"h","pid":null,"reqId":"req-1"}"#,
                Some("h::req-1"),
            ),
            (
                r#"{"hostname":null,"pid":7,"reqId":"req-1"}"#,
                Some(":7:req-1"),
            ),
            (r#"{"hostname":"h","pid":7}"#, None),
            (r#"{"hostname":"h","pid":7,"reqId":""}"#, None),
            (r#"{"hostname":"h","pid":7,"reqId":5}"#, None),
            (r#"{"hostname":"h","pid":"seven","reqId":"req-1"}"#, None),
            (r#"{"hostname":"h","pid":"7","reqId":"req-1"}"#, None),
            (r#"{"hostname":"h","pid":7.0,"reqId":"req-1"}"#, None),
            (r#"{"hostname":"h","pid":-1,"reqId":"req-1"}"#, None),
            (r#"{"hostname":5,"pid":7,"reqId":"req-1"}"#, None),
            (r#"{"hostname":"h","pid":7,"REQID":"req-1"}"#, None),
            (r#"{}"#, None),
        ];
        for (line, want) in cases {
            let Value::Object(obj) = serde_json::from_str::<Value>(line).unwrap() else {
                panic!("not an object: {line}");
            };
            assert_eq!(request_key(&obj).as_deref(), want, "{line}");
        }
    }

    #[test]
    fn pages_sorted_by_requests() {
        let mut s = Stats::new(500.0, 0);

        request(&mut s, "req-1", "/b", 200, 1.0);
        for i in 2..5 {
            request(&mut s, &format!("req-{i}"), "/a", 200, 1.0);
        }

        let paths: Vec<_> = s.snapshot().pages.into_iter().map(|p| p.path).collect();
        assert_eq!(paths, vec!["/a", "/b"]);
    }

    #[test]
    fn snapshot_json_shape() {
        let mut s = Stats::new(500.0, 1796079093000);

        s.record(INCOMING.as_bytes());
        s.record(COMPLETED.as_bytes());

        assert_eq!(
            serde_json::to_value(s.snapshot()).unwrap(),
            json!({
                "started_at": 1796079093000u64,
                "lines": 2,
                "unparsed": 0,
                "error_lines": 0,
                "unmatched": 0,
                "pages": [{
                    "method": "GET",
                    "path": "/home",
                    "requests": 1,
                    "errors": 0,
                    "slow": 0,
                    "avg_ms": 1.5,
                    "max_ms": 1.5,
                    "status": {"200": 1}
                }]
            })
        );
    }
}
