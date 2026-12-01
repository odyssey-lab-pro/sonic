#[derive(Debug, PartialEq)]
pub struct Config {
    pub host: String,
    pub port: u16,
    pub brokers: String,
    pub topic: String,
    pub group: String,
    pub slow_ms: f64,
}

impl Config {
    pub fn from_env(get: impl Fn(&str) -> Option<String>) -> Result<Config, String> {
        let var = |name: &str, default: &str| {
            get(name)
                .filter(|value| !value.trim().is_empty())
                .unwrap_or_else(|| default.to_string())
        };
        let port = var("PORT", "3200")
            .parse::<u16>()
            .map_err(|_| "PORT must be a port number".to_string())?;
        let slow_ms = var("SLOW_MS", "500")
            .parse::<f64>()
            .ok()
            .filter(|ms| ms.is_finite() && *ms >= 0.0)
            .ok_or_else(|| "SLOW_MS must be a number of milliseconds, 0 or more".to_string())?;
        Ok(Config {
            host: var("HOST", "127.0.0.1"),
            port,
            brokers: var("KAFKA_BROKERS", "localhost:9092"),
            topic: var("KAFKA_TOPIC", "sonic-logs"),
            group: var("KAFKA_GROUP", "log-stats"),
            slow_ms,
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::collections::HashMap;

    fn env(pairs: &[(&str, &str)]) -> impl Fn(&str) -> Option<String> + use<> {
        let map: HashMap<String, String> = pairs
            .iter()
            .map(|(k, v)| (k.to_string(), v.to_string()))
            .collect();
        move |key| map.get(key).cloned()
    }

    #[test]
    fn defaults() {
        assert_eq!(
            Config::from_env(env(&[])),
            Ok(Config {
                host: "127.0.0.1".into(),
                port: 3200,
                brokers: "localhost:9092".into(),
                topic: "sonic-logs".into(),
                group: "log-stats".into(),
                slow_ms: 500.0,
            })
        );
    }

    #[test]
    fn blank_values_use_defaults() {
        let c = Config::from_env(env(&[("PORT", ""), ("KAFKA_GROUP", "  ")])).unwrap();

        assert_eq!(c.port, 3200);
        assert_eq!(c.group, "log-stats");
    }

    #[test]
    fn overrides() {
        let c = Config::from_env(env(&[
            ("HOST", "0.0.0.0"),
            ("PORT", "3201"),
            ("KAFKA_BROKERS", "a:1,b:2"),
            ("KAFKA_TOPIC", "other-logs"),
            ("KAFKA_GROUP", "other"),
            ("SLOW_MS", "250"),
        ]));

        assert_eq!(
            c,
            Ok(Config {
                host: "0.0.0.0".into(),
                port: 3201,
                brokers: "a:1,b:2".into(),
                topic: "other-logs".into(),
                group: "other".into(),
                slow_ms: 250.0,
            })
        );
    }

    #[test]
    fn rejects_bad_numbers() {
        for (name, value) in [
            ("PORT", "abc"),
            ("PORT", "70000"),
            ("SLOW_MS", "abc"),
            ("SLOW_MS", "-1"),
        ] {
            let err = Config::from_env(env(&[(name, value)])).unwrap_err();
            assert!(err.contains(name), "{name}={value} gave: {err}");
        }
    }
}
