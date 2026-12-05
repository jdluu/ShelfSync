use std::sync::Mutex;
use std::time::{Duration, Instant};

pub type ProgressCallback = Box<dyn Fn(u64, Option<u64>) + Send + Sync>;

/// How often a download reports progress to the UI at most. Chunks arrive
/// every few kilobytes; forwarding each one floods the IPC bridge and
/// re-renders the UI hundreds of times a second for no visible gain.
pub const PROGRESS_INTERVAL: Duration = Duration::from_millis(150);

/// Wraps `callback` so it fires at most once per `interval`. The start
/// (0 bytes) and the final byte of a known-length download always get
/// through, so the UI never sticks at a stale percentage.
pub fn throttled(callback: ProgressCallback, interval: Duration) -> ProgressCallback {
    let last_sent: Mutex<Option<Instant>> = Mutex::new(None);
    Box::new(move |received, total| {
        let boundary = received == 0 || total == Some(received);
        let now = Instant::now();
        {
            let Ok(mut last) = last_sent.lock() else {
                return;
            };
            let due = last.is_none_or(|at| now.duration_since(at) >= interval);
            if !boundary && !due {
                return;
            }
            *last = Some(now);
        }
        callback(received, total);
    })
}

pub(crate) fn emit_progress(
    progress_callback: &Option<ProgressCallback>,
    received: u64,
    total_bytes: Option<u64>,
) {
    if let Some(cb) = progress_callback {
        cb(received, total_bytes);
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::{Arc, Mutex};

    #[test]
    fn emit_progress_invokes_callback_when_present() {
        let log: Arc<Mutex<Vec<(u64, Option<u64>)>>> = Arc::new(Mutex::new(Vec::new()));
        let sink = log.clone();
        let callback: Option<ProgressCallback> = Some(Box::new(move |received, total| {
            sink.lock().unwrap().push((received, total));
        }));

        emit_progress(&callback, 0, Some(100));
        emit_progress(&callback, 50, Some(100));

        assert_eq!(*log.lock().unwrap(), vec![(0, Some(100)), (50, Some(100))]);
    }

    fn recording() -> (Arc<Mutex<Vec<(u64, Option<u64>)>>>, ProgressCallback) {
        let log = Arc::new(Mutex::new(Vec::new()));
        let sink = log.clone();
        let callback: ProgressCallback = Box::new(move |received, total| {
            sink.lock().unwrap().push((received, total));
        });
        (log, callback)
    }

    #[test]
    fn throttled_drops_bursts_but_keeps_start_and_finish() {
        let (log, callback) = recording();
        let throttled = throttled(callback, Duration::from_secs(3600));

        throttled(0, Some(1000));
        for received in (10..1000).step_by(10) {
            throttled(received, Some(1000));
        }
        throttled(1000, Some(1000));

        assert_eq!(
            *log.lock().unwrap(),
            vec![(0, Some(1000)), (1000, Some(1000))]
        );
    }

    #[test]
    fn throttled_reports_again_once_the_interval_passes() {
        let (log, callback) = recording();
        let throttled = throttled(callback, Duration::ZERO);

        throttled(10, None);
        throttled(20, None);

        assert_eq!(*log.lock().unwrap(), vec![(10, None), (20, None)]);
    }

    #[test]
    fn throttled_first_report_mid_stream_gets_through() {
        let (log, callback) = recording();
        let throttled = throttled(callback, Duration::from_secs(3600));

        throttled(500, None);
        throttled(600, None);

        assert_eq!(*log.lock().unwrap(), vec![(500, None)]);
    }

    #[test]
    fn emit_progress_without_callback_is_noop() {
        let callback: Option<ProgressCallback> = None;
        emit_progress(&callback, 1, None);
    }
}
