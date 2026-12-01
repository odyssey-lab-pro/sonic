package main

import (
	"context"
	"errors"
	"log"
	"net"
	"net/http"
	"os"
	"os/signal"
	"strings"
	"syscall"
	"time"

	"github.com/twmb/franz-go/pkg/kgo"
)

type config struct {
	host    string
	port    string
	topic   string
	brokers []string
}

func loadConfig(getenv func(string) string) config {
	c := config{host: "127.0.0.1", port: "3100", topic: "sonic-logs", brokers: []string{"localhost:9092"}}
	if v := getenv("HOST"); v != "" {
		c.host = v
	}
	if v := getenv("PORT"); v != "" {
		c.port = v
	}
	if v := getenv("KAFKA_TOPIC"); v != "" {
		c.topic = v
	}
	var brokers []string
	for _, b := range strings.Split(getenv("KAFKA_BROKERS"), ",") {
		if b = strings.TrimSpace(b); b != "" {
			brokers = append(brokers, b)
		}
	}
	if len(brokers) > 0 {
		c.brokers = brokers
	}
	return c
}

func main() {
	cfg := loadConfig(os.Getenv)

	client, err := kgo.NewClient(kgo.SeedBrokers(cfg.brokers...), kgo.RecordDeliveryTimeout(10*time.Second))
	if err != nil {
		log.Fatalf("kafka client: %v", err)
	}

	srv := &http.Server{
		Addr:              net.JoinHostPort(cfg.host, cfg.port),
		Handler:           newHandler(client, cfg.topic, 1500*time.Millisecond, log.Printf),
		ReadHeaderTimeout: 5 * time.Second,
	}

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	go func() {
		log.Printf("log-gateway listening on %s, brokers %s, topic %s", srv.Addr, strings.Join(cfg.brokers, ","), cfg.topic)
		if err := srv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			log.Fatalf("http: %v", err)
		}
	}()

	<-ctx.Done()
	log.Printf("shutting down")
	shutdownCtx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	if err := srv.Shutdown(shutdownCtx); err != nil {
		log.Printf("http shutdown: %v", err)
	}
	if err := client.Flush(shutdownCtx); err != nil {
		log.Printf("kafka flush: %v", err)
	}
	client.Close()
}
