package main

import (
	"context"
	"errors"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/twmb/franz-go/pkg/kgo"
)

type fakeProducer struct {
	calls   int
	records []*kgo.Record
	err     error
	block   bool
}

func (f *fakeProducer) ProduceSync(ctx context.Context, rs ...*kgo.Record) kgo.ProduceResults {
	f.calls++
	f.records = append(f.records, rs...)
	err := f.err
	if f.block {
		<-ctx.Done()
		err = ctx.Err()
	}
	results := make(kgo.ProduceResults, len(rs))
	for i, r := range rs {
		results[i] = kgo.ProduceResult{Record: r, Err: err}
	}
	return results
}

func newTestHandler(p producer, timeout time.Duration) (http.Handler, *[]string) {
	logged := &[]string{}
	h := newHandler(p, "sonic-logs", timeout, func(format string, args ...any) {
		*logged = append(*logged, fmt.Sprintf(format, args...))
	})
	return h, logged
}

func send(h http.Handler, method, path, contentType, body string) *httptest.ResponseRecorder {
	req := httptest.NewRequest(method, path, strings.NewReader(body))
	if contentType != "" {
		req.Header.Set("Content-Type", contentType)
	}
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	return rec
}

func TestPostArrayProducesOneRecordPerObject(t *testing.T) {
	p := &fakeProducer{}
	h, _ := newTestHandler(p, time.Second)

	rec := send(h, http.MethodPost, "/log", "application/json",
		`[{"hostname":"h","pid":7,"reqId":"req-1","msg":"incoming request"},{"msg":"no key"}]`)

	if rec.Code != http.StatusNoContent {
		t.Fatalf("status = %d, want 204", rec.Code)
	}
	if len(p.records) != 2 {
		t.Fatalf("records = %d, want 2", len(p.records))
	}
	first, second := p.records[0], p.records[1]
	if first.Topic != "sonic-logs" || second.Topic != "sonic-logs" {
		t.Errorf("topics = %q, %q, want sonic-logs", first.Topic, second.Topic)
	}
	if string(first.Key) != "h:7:req-1" {
		t.Errorf("first key = %q, want h:7:req-1", first.Key)
	}
	if second.Key != nil {
		t.Errorf("second key = %q, want none", second.Key)
	}
	if string(first.Value) != `{"hostname":"h","pid":7,"reqId":"req-1","msg":"incoming request"}` {
		t.Errorf("first value = %s", first.Value)
	}
	if string(second.Value) != `{"msg":"no key"}` {
		t.Errorf("second value = %s", second.Value)
	}
}

func TestPostSingleObject(t *testing.T) {
	p := &fakeProducer{}
	h, _ := newTestHandler(p, time.Second)

	rec := send(h, http.MethodPost, "/log", "application/json", `{"msg":"hi"}`)

	if rec.Code != http.StatusNoContent {
		t.Fatalf("status = %d, want 204", rec.Code)
	}
	if len(p.records) != 1 || string(p.records[0].Value) != `{"msg":"hi"}` {
		t.Fatalf("records = %v, want one {\"msg\":\"hi\"}", p.records)
	}
}

func TestNonObjectsAreSkipped(t *testing.T) {
	p := &fakeProducer{}
	h, _ := newTestHandler(p, time.Second)

	rec := send(h, http.MethodPost, "/log", "application/json", `[1,"x",null,{"msg":"ok"},[2]]`)

	if rec.Code != http.StatusNoContent {
		t.Fatalf("status = %d, want 204", rec.Code)
	}
	if len(p.records) != 1 || string(p.records[0].Value) != `{"msg":"ok"}` {
		t.Fatalf("records = %v, want only {\"msg\":\"ok\"}", p.records)
	}
}

func TestEmptyArrayProducesNothing(t *testing.T) {
	p := &fakeProducer{}
	h, _ := newTestHandler(p, time.Second)

	rec := send(h, http.MethodPost, "/log", "application/json", `[]`)

	if rec.Code != http.StatusNoContent {
		t.Fatalf("status = %d, want 204", rec.Code)
	}
	if p.calls != 0 {
		t.Fatalf("producer called %d times, want 0", p.calls)
	}
}

func TestValueIsCompacted(t *testing.T) {
	p := &fakeProducer{}
	h, _ := newTestHandler(p, time.Second)

	send(h, http.MethodPost, "/log", "application/json", "{ \"msg\" : \"a b\" ,\n \"n\": 1 }")

	if len(p.records) != 1 || string(p.records[0].Value) != `{"msg":"a b","n":1}` {
		t.Fatalf("records = %v, want one {\"msg\":\"a b\",\"n\":1}", p.records)
	}
}

func TestContentTypeWithCharsetIsAccepted(t *testing.T) {
	p := &fakeProducer{}
	h, _ := newTestHandler(p, time.Second)

	rec := send(h, http.MethodPost, "/log", "application/json; charset=utf-8", `{"msg":"hi"}`)

	if rec.Code != http.StatusNoContent || len(p.records) != 1 {
		t.Fatalf("status = %d, records = %d, want 204 and 1", rec.Code, len(p.records))
	}
}

func TestRejectedRequestsProduceNothing(t *testing.T) {
	tests := []struct {
		name        string
		method      string
		contentType string
		body        string
		want        int
	}{
		{"invalid JSON", http.MethodPost, "application/json", `[{"msg":`, http.StatusBadRequest},
		{"empty body", http.MethodPost, "application/json", ``, http.StatusBadRequest},
		{"body over 1 MiB", http.MethodPost, "application/json", "[" + strings.Repeat(" ", 1<<20) + "]", http.StatusRequestEntityTooLarge},
		{"plain text", http.MethodPost, "text/plain", `{"msg":"hi"}`, http.StatusUnsupportedMediaType},
		{"no content type", http.MethodPost, "", `{"msg":"hi"}`, http.StatusUnsupportedMediaType},
		{"wrong method", http.MethodGet, "", ``, http.StatusMethodNotAllowed},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			p := &fakeProducer{}
			h, _ := newTestHandler(p, time.Second)

			rec := send(h, tt.method, "/log", tt.contentType, tt.body)

			if rec.Code != tt.want {
				t.Errorf("status = %d, want %d", rec.Code, tt.want)
			}
			if p.calls != 0 {
				t.Errorf("producer called %d times, want 0", p.calls)
			}
		})
	}
}

func TestProducerErrorGives503(t *testing.T) {
	p := &fakeProducer{err: errors.New("broker down")}
	h, logged := newTestHandler(p, time.Second)

	rec := send(h, http.MethodPost, "/log", "application/json", `{"msg":"hi"}`)

	if rec.Code != http.StatusServiceUnavailable {
		t.Fatalf("status = %d, want 503", rec.Code)
	}
	if len(*logged) != 1 || !strings.Contains((*logged)[0], "broker down") {
		t.Fatalf("logged = %q, want one line mentioning the error", *logged)
	}
}

func TestSlowProducerTimesOut(t *testing.T) {
	p := &fakeProducer{block: true}
	h, _ := newTestHandler(p, 50*time.Millisecond)

	start := time.Now()
	rec := send(h, http.MethodPost, "/log", "application/json", `{"msg":"hi"}`)
	elapsed := time.Since(start)

	if rec.Code != http.StatusServiceUnavailable {
		t.Fatalf("status = %d, want 503", rec.Code)
	}
	if elapsed > time.Second {
		t.Fatalf("took %v, want under 1s", elapsed)
	}
}

type stuckProducer struct{ release chan struct{} }

func (s *stuckProducer) ProduceSync(ctx context.Context, rs ...*kgo.Record) kgo.ProduceResults {
	<-s.release
	return make(kgo.ProduceResults, len(rs))
}

func TestProducerThatIgnoresDeadlineStillGives503(t *testing.T) {
	p := &stuckProducer{release: make(chan struct{})}
	t.Cleanup(func() { close(p.release) })
	h, logged := newTestHandler(p, 50*time.Millisecond)

	done := make(chan *httptest.ResponseRecorder, 1)
	go func() { done <- send(h, http.MethodPost, "/log", "application/json", `{"msg":"hi"}`) }()

	select {
	case rec := <-done:
		if rec.Code != http.StatusServiceUnavailable {
			t.Fatalf("status = %d, want 503", rec.Code)
		}
	case <-time.After(time.Second):
		t.Fatal("no answer within 1s while the producer ignored the deadline")
	}
	if len(*logged) != 1 {
		t.Fatalf("logged = %q, want one line", *logged)
	}
}

func TestHealthz(t *testing.T) {
	h, _ := newTestHandler(&fakeProducer{}, time.Second)

	rec := send(h, http.MethodGet, "/healthz", "", "")

	if rec.Code != http.StatusOK || rec.Body.String() != "ok" {
		t.Fatalf("got %d %q, want 200 \"ok\"", rec.Code, rec.Body.String())
	}
}

func TestRecordKey(t *testing.T) {
	tests := []struct {
		name string
		line string
		want string
	}{
		{"all fields", `{"hostname":"h","pid":7,"reqId":"req-1"}`, "h:7:req-1"},
		{"no hostname", `{"pid":7,"reqId":"req-1"}`, ":7:req-1"},
		{"no pid", `{"hostname":"h","reqId":"req-1"}`, "h::req-1"},
		{"no reqId", `{"hostname":"h","pid":7}`, ""},
		{"empty reqId", `{"hostname":"h","pid":7,"reqId":""}`, ""},
		{"pid is not a number", `{"hostname":"h","pid":"seven","reqId":"req-1"}`, ""},
		{"pid is a numeric string", `{"hostname":"h","pid":"7","reqId":"req-1"}`, ""},
		{"pid has a fraction", `{"hostname":"h","pid":7.0,"reqId":"req-1"}`, ""},
		{"pid is negative", `{"hostname":"h","pid":-1,"reqId":"req-1"}`, ""},
		{"pid is null", `{"hostname":"h","pid":null,"reqId":"req-1"}`, "h::req-1"},
		{"hostname is a number", `{"hostname":5,"pid":7,"reqId":"req-1"}`, ""},
		{"hostname is null", `{"hostname":null,"pid":7,"reqId":"req-1"}`, ":7:req-1"},
		{"key names are case sensitive", `{"hostname":"h","pid":7,"REQID":"req-1"}`, ""},
		{"reqId is a number", `{"hostname":"h","pid":7,"reqId":5}`, ""},
		{"invalid JSON", `{"hostname"`, ""},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			got := recordKey([]byte(tt.line))
			if tt.want == "" {
				if got != nil {
					t.Fatalf("key = %q, want none", got)
				}
				return
			}
			if string(got) != tt.want {
				t.Fatalf("key = %q, want %q", got, tt.want)
			}
		})
	}
}
