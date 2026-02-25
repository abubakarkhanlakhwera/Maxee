use anyhow::Result;
use futures_util::Stream;
use serde::{Deserialize, Serialize};
use std::pin::Pin;

#[cfg(target_os = "windows")]
mod windows;
#[cfg(target_os = "windows")]
use windows::{SpeakerInput as PlatformSpeakerInput, SpeakerStream as PlatformSpeakerStream};

mod commands;

// Re-export commands for tauri handler
pub use commands::*;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AudioDevice {
    pub id: String,
    pub name: String,
    pub is_default: bool,
}

#[cfg(target_os = "windows")]
pub(crate) fn list_output_devices() -> Result<Vec<AudioDevice>> {
    windows::get_output_devices()
}

#[cfg(not(target_os = "windows"))]
pub(crate) fn list_output_devices() -> Result<Vec<AudioDevice>> {
    Ok(vec![])
}

/// Platform-agnostic speaker input wrapper.
pub struct SpeakerInput {
    #[cfg(target_os = "windows")]
    inner: PlatformSpeakerInput,
}

impl SpeakerInput {
    #[cfg(target_os = "windows")]
    pub fn new() -> Result<Self> {
        let inner = PlatformSpeakerInput::new(None)?;
        Ok(Self { inner })
    }

    #[cfg(target_os = "windows")]
    pub fn new_with_device(device_id: Option<String>) -> Result<Self> {
        let inner = PlatformSpeakerInput::new(device_id)?;
        Ok(Self { inner })
    }

    #[cfg(not(target_os = "windows"))]
    pub fn new() -> Result<Self> {
        Err(anyhow::anyhow!(
            "System audio capture is not supported on this platform"
        ))
    }

    #[cfg(not(target_os = "windows"))]
    pub fn new_with_device(_device_id: Option<String>) -> Result<Self> {
        Err(anyhow::anyhow!(
            "System audio capture is not supported on this platform"
        ))
    }

    #[cfg(target_os = "windows")]
    pub fn stream(self) -> SpeakerStream {
        let inner = self.inner.stream();
        SpeakerStream { inner }
    }

    #[cfg(not(target_os = "windows"))]
    pub fn stream(self) -> SpeakerStream {
        unimplemented!("SpeakerInput::stream is not supported on this platform")
    }
}

/// Stream of f32 audio samples from the speaker.
pub struct SpeakerStream {
    #[cfg(target_os = "windows")]
    inner: PlatformSpeakerStream,
}

impl Stream for SpeakerStream {
    type Item = f32;

    fn poll_next(
        mut self: Pin<&mut Self>,
        cx: &mut std::task::Context<'_>,
    ) -> std::task::Poll<Option<Self::Item>> {
        #[cfg(target_os = "windows")]
        {
            Pin::new(&mut self.inner).poll_next(cx)
        }

        #[cfg(not(target_os = "windows"))]
        {
            let _ = cx;
            std::task::Poll::Pending
        }
    }
}

impl SpeakerStream {
    pub fn sample_rate(&self) -> u32 {
        #[cfg(target_os = "windows")]
        return self.inner.sample_rate();

        #[cfg(not(target_os = "windows"))]
        0
    }
}
