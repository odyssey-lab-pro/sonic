mod config;
mod stats;

use axum::{Json, Router, extract::State, routing::get};
use config::Config;
use rdkafka::{
    ClientConfig, Message,
    consumer::{CommitMode, Consumer, StreamConsumer},
    error::KafkaError,
    types::RDKafkaErrorCode,
};
use stats::{Snapshot, Stats};
use std::{
    process,
    sync::{Arc, Mutex, mpsc},
    time::{Duration, SystemTime, UNIX_EPOCH},
};
use tokio::signal::unix::{SignalKind, signal};

type Shared = Arc<Mutex<Stats>>;

#[tokio::main]
async fn main() {
    let cfg = Config::from_env(|name| std::env::var(name).ok()).unwrap_or_else(|err| {
        eprintln!("{err}");
        process::exit(2);
    });

    let started_at = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|elapsed| elapsed.as_millis() as u64)
        .unwrap_or(0);
    let shared: Shared = Arc::new(Mutex::new(Stats::new(cfg.slow_ms, started_at)));

    let consumer: StreamConsumer = ClientConfig::new()
        .set("bootstrap.servers", &cfg.brokers)
        .set("group.id", &cfg.group)
        .set("auto.offset.reset", "earliest")
        .set("enable.auto.offset.store", "false")
        .create()
        .unwrap_or_else(|err| {
            eprintln!("kafka consumer: {err}");
            process::exit(1);
        });
    consumer.subscribe(&[&cfg.topic]).unwrap_or_else(|err| {
        eprintln!("subscribe to {}: {err}", cfg.topic);
        process::exit(1);
    });

    let app = Router::new()
        .route("/stats", get(snapshot))
        .route("/healthz", get(|| async { "ok" }))
        .with_state(shared.clone());
    let listener = tokio::net::TcpListener::bind((cfg.host.as_str(), cfg.port))
        .await
        .unwrap_or_else(|err| {
            eprintln!("listen on {}:{}: {err}", cfg.host, cfg.port);
            process::exit(1);
        });
    println!(
        "log-stats listening on {}:{}, brokers {}, topic {}, group {}",
        cfg.host, cfg.port, cfg.brokers, cfg.topic, cfg.group
    );

    tokio::select! {
        result = axum::serve(listener, app) => {
            if let Err(err) = result {
                eprintln!("http: {err}");
            }
        }
        _ = consume(&consumer, &shared) => {}
        _ = shutdown_signal() => println!("shutting down"),
    }

    let (done, finished) = mpsc::channel();
    std::thread::spawn(move || {
        match consumer.commit_consumer_state(CommitMode::Sync) {
            Ok(()) | Err(KafkaError::ConsumerCommit(RDKafkaErrorCode::NoOffset)) => {}
            Err(err) => eprintln!("commit on exit: {err}"),
        }
        drop(consumer);
        let _ = done.send(());
    });
    if finished.recv_timeout(Duration::from_secs(5)).is_err() {
        eprintln!("kafka did not answer within 5 s, exiting without a final commit");
    }
}

async fn consume(consumer: &StreamConsumer, shared: &Shared) {
    loop {
        match consumer.recv().await {
            Ok(message) => {
                let payload = message.payload().unwrap_or_default();
                let completed = shared.lock().expect("stats lock").record(payload);
                if let Some(c) = completed {
                    println!(
                        "p{}@{} {} {} -> {} in {:.1} ms",
                        message.partition(),
                        message.offset(),
                        c.method,
                        c.path,
                        c.status,
                        c.ms
                    );
                }
                if let Err(err) = consumer.store_offset_from_message(&message) {
                    eprintln!("store offset: {err}");
                }
            }
            Err(err) => eprintln!("kafka: {err}"),
        }
    }
}

async fn snapshot(State(shared): State<Shared>) -> Json<Snapshot> {
    Json(shared.lock().expect("stats lock").snapshot())
}

async fn shutdown_signal() {
    let Ok(mut terminate) = signal(SignalKind::terminate()) else {
        let _ = tokio::signal::ctrl_c().await;
        return;
    };
    tokio::select! {
        _ = tokio::signal::ctrl_c() => {}
        _ = terminate.recv() => {}
    }
}
