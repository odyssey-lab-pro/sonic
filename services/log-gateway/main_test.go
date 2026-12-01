package main

import (
	"reflect"
	"testing"
)

func envFrom(values map[string]string) func(string) string {
	return func(key string) string { return values[key] }
}

func TestLoadConfigDefaults(t *testing.T) {
	got := loadConfig(envFrom(nil))

	want := config{host: "127.0.0.1", port: "3100", topic: "sonic-logs", brokers: []string{"localhost:9092"}}
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("config = %+v, want %+v", got, want)
	}
}

func TestLoadConfigOverrides(t *testing.T) {
	got := loadConfig(envFrom(map[string]string{
		"HOST":          "0.0.0.0",
		"PORT":          "4000",
		"KAFKA_TOPIC":   "other-logs",
		"KAFKA_BROKERS": " a:1, ,b:2 ",
	}))

	want := config{host: "0.0.0.0", port: "4000", topic: "other-logs", brokers: []string{"a:1", "b:2"}}
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("config = %+v, want %+v", got, want)
	}
}

func TestLoadConfigBlankBrokersUseDefault(t *testing.T) {
	got := loadConfig(envFrom(map[string]string{"KAFKA_BROKERS": " , "}))

	if !reflect.DeepEqual(got.brokers, []string{"localhost:9092"}) {
		t.Fatalf("brokers = %v, want [localhost:9092]", got.brokers)
	}
}
