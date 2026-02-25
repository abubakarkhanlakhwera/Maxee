// Audio device selection page — lists system audio output devices
// and allows selecting which one to capture (FR-031, FR-032).

import { useState, useEffect, useCallback } from "react";
import { PageLayout } from "@/layouts";
import { Header, Button, Card } from "@/components";
import { Volume2, RefreshCw, CheckCircle2, AlertCircle } from "lucide-react";

interface AudioDevice {
  id: string;
  name: string;
  is_default: boolean;
}

const SELECTED_DEVICE_KEY = "imax_audio_device_id";

const Audio = () => {
  const [devices, setDevices] = useState<AudioDevice[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string | null>(() => {
    try {
      return localStorage.getItem(SELECTED_DEVICE_KEY);
    } catch {
      return null;
    }
  });
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isCapturing, setIsCapturing] = useState(false);

  const loadDevices = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const { invoke } = await import("@tauri-apps/api/core");
      const deviceList = await invoke<AudioDevice[]>("get_output_devices");
      setDevices(deviceList);

      // Auto-select default device if none selected
      if (!selectedDeviceId && deviceList.length > 0) {
        const defaultDevice = deviceList.find((d) => d.is_default);
        if (defaultDevice) {
          setSelectedDeviceId(defaultDevice.id);
          localStorage.setItem(SELECTED_DEVICE_KEY, defaultDevice.id);
        }
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Failed to load audio devices. Make sure you're running in the desktop app."
      );
    } finally {
      setIsLoading(false);
    }
  }, [selectedDeviceId]);

  const loadCaptureStatus = useCallback(async () => {
    try {
      const { invoke } = await import("@tauri-apps/api/core");
      const status = await invoke<boolean>("get_capture_status");
      setIsCapturing(status);
    } catch {
      // Not in Tauri
    }
  }, []);

  useEffect(() => {
    loadDevices();
    loadCaptureStatus();
  }, [loadDevices, loadCaptureStatus]);

  const selectDevice = (deviceId: string) => {
    setSelectedDeviceId(deviceId);
    try {
      localStorage.setItem(SELECTED_DEVICE_KEY, deviceId);
    } catch {
      // Storage unavailable
    }
  };

  return (
    <PageLayout
      title="Audio Settings"
      description="Configure audio devices for system audio capture and transcription"
    >
      {/* Output devices */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <Header
            title="Audio Output Devices"
            description="Select the audio output device to capture system audio from. This is used for meeting transcription and the system audio capture feature."
            isMainTitle
          />
          <Button
            variant="outline"
            size="sm"
            onClick={loadDevices}
            disabled={isLoading}
          >
            <RefreshCw className={`size-4 mr-2 ${isLoading ? "animate-spin" : ""}`} />
            Refresh
          </Button>
        </div>

        {error && (
          <div className="flex items-center gap-2 text-sm text-destructive bg-destructive/10 p-3 rounded-lg">
            <AlertCircle className="size-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {isCapturing && (
          <div className="flex items-center gap-2 text-sm text-amber-500 bg-amber-500/10 p-3 rounded-lg">
            <Volume2 className="size-4 shrink-0 animate-pulse" />
            <span>System audio capture is currently active. Stop capture before changing devices.</span>
          </div>
        )}

        {isLoading ? (
          <div className="text-sm text-muted-foreground py-8 text-center">
            Loading audio devices...
          </div>
        ) : devices.length === 0 ? (
          <div className="text-sm text-muted-foreground py-8 text-center">
            No audio output devices found. Make sure an audio device is connected.
          </div>
        ) : (
          <div className="space-y-2">
            {devices.map((device) => (
              <Card
                key={device.id}
                className={`relative p-4 border lg:border-2 shadow-none cursor-pointer transition-all ${
                  selectedDeviceId === device.id
                    ? "border-primary"
                    : "border-border hover:border-primary/50"
                } ${isCapturing ? "opacity-60 pointer-events-none" : ""}`}
                onClick={() => !isCapturing && selectDevice(device.id)}
              >
                <div className="flex items-center gap-3">
                  <Volume2 className="size-5 text-muted-foreground shrink-0" />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-medium truncate">
                        {device.name}
                      </h3>
                      {device.is_default && (
                        <span className="text-[10px] font-medium text-blue-400 bg-blue-400/10 px-1.5 py-0.5 rounded-full shrink-0">
                          Default
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground truncate mt-0.5">
                      {device.id}
                    </p>
                  </div>
                  {selectedDeviceId === device.id && (
                    <CheckCircle2 className="size-5 text-green-500 shrink-0" />
                  )}
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>

      {/* Info section */}
      <div className="pt-4 border-t border-border space-y-2">
        <Header
          title="How it works"
          description=""
          isMainTitle
        />
        <ul className="text-xs text-muted-foreground space-y-1.5 list-disc pl-4">
          <li>System audio capture records audio playing through your selected output device (speakers/headphones)</li>
          <li>Use the keyboard shortcut to toggle system audio capture on/off</li>
          <li>Captured audio is processed locally for voice activity detection before transcription</li>
          <li>Only audio segments with detected speech are sent for transcription</li>
        </ul>
      </div>
    </PageLayout>
  );
};

export default Audio;
