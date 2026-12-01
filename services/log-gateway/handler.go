package main

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"io"
	"mime"
	"net/http"
	"strconv"
	"time"

	"github.com/twmb/franz-go/pkg/kgo"
)

const maxBodyBytes = 1 << 20

type producer interface {
	ProduceSync(ctx context.Context, rs ...*kgo.Record) kgo.ProduceResults
}

func newHandler(p producer, topic string, timeout time.Duration, logf func(string, ...any)) http.Handler {
	mux := http.NewServeMux()

	mux.HandleFunc("GET /healthz", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "text/plain; charset=utf-8")
		_, _ = w.Write([]byte("ok"))
	})

	mux.HandleFunc("POST /log", func(w http.ResponseWriter, r *http.Request) {
		mediaType, _, err := mime.ParseMediaType(r.Header.Get("Content-Type"))
		if err != nil || mediaType != "application/json" {
			http.Error(w, "content type must be application/json", http.StatusUnsupportedMediaType)
			return
		}

		body, err := io.ReadAll(http.MaxBytesReader(w, r.Body, maxBodyBytes))
		if err != nil {
			var tooLarge *http.MaxBytesError
			if errors.As(err, &tooLarge) {
				http.Error(w, "body too large", http.StatusRequestEntityTooLarge)
				return
			}
			http.Error(w, "could not read body", http.StatusBadRequest)
			return
		}

		entries, err := parseEntries(body)
		if err != nil {
			http.Error(w, "invalid JSON", http.StatusBadRequest)
			return
		}

		records := make([]*kgo.Record, 0, len(entries))
		for _, entry := range entries {
			if !isObject(entry) {
				continue
			}
			var value bytes.Buffer
			if err := json.Compact(&value, entry); err != nil {
				continue
			}
			records = append(records, &kgo.Record{Topic: topic, Key: recordKey(entry), Value: value.Bytes()})
		}
		if len(records) == 0 {
			w.WriteHeader(http.StatusNoContent)
			return
		}

		ctx, cancel := context.WithTimeout(r.Context(), timeout)
		defer cancel()
		produced := make(chan error, 1)
		go func() { produced <- p.ProduceSync(ctx, records...).FirstErr() }()
		select {
		case err = <-produced:
		case <-ctx.Done():
			err = ctx.Err()
		}
		if err != nil {
			logf("produce to %s failed: %v", topic, err)
			http.Error(w, "kafka unavailable", http.StatusServiceUnavailable)
			return
		}
		w.WriteHeader(http.StatusNoContent)
	})

	return mux
}

func parseEntries(body []byte) ([]json.RawMessage, error) {
	trimmed := bytes.TrimSpace(body)
	if len(trimmed) > 0 && trimmed[0] == '[' {
		var entries []json.RawMessage
		if err := json.Unmarshal(trimmed, &entries); err != nil {
			return nil, err
		}
		return entries, nil
	}
	var entry json.RawMessage
	if err := json.Unmarshal(trimmed, &entry); err != nil {
		return nil, err
	}
	return []json.RawMessage{entry}, nil
}

func isObject(entry json.RawMessage) bool {
	trimmed := bytes.TrimSpace(entry)
	return len(trimmed) > 0 && trimmed[0] == '{'
}

func recordKey(line []byte) []byte {
	var fields map[string]json.RawMessage
	if err := json.Unmarshal(line, &fields); err != nil {
		return nil
	}
	var reqID string
	if err := json.Unmarshal(fields["reqId"], &reqID); err != nil || reqID == "" {
		return nil
	}
	var hostname string
	if raw := fields["hostname"]; !isNull(raw) {
		if err := json.Unmarshal(raw, &hostname); err != nil {
			return nil
		}
	}
	var pid string
	if raw := fields["pid"]; !isNull(raw) {
		n, err := strconv.ParseUint(string(raw), 10, 64)
		if err != nil {
			return nil
		}
		pid = strconv.FormatUint(n, 10)
	}
	return []byte(hostname + ":" + pid + ":" + reqID)
}

func isNull(raw json.RawMessage) bool {
	return len(raw) == 0 || string(raw) == "null"
}
