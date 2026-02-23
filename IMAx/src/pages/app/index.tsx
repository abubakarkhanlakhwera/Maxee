import { Card, DragButton, Button } from "@/components";
import { Completion } from "./components";
import { useAppOverlay } from "@/hooks";
import { SparklesIcon } from "lucide-react";
import { ErrorBoundary } from "react-error-boundary";
import { ErrorLayout } from "@/layouts";

const App = () => {
  const { isHidden } = useAppOverlay();

  const focusDashboard = async () => {
    try {
      const { WebviewWindow } = await import("@tauri-apps/api/webviewWindow");
      const mainWindow = await WebviewWindow.getByLabel("main");
      if (mainWindow) {
        await mainWindow.show();
        await mainWindow.setFocus();
      }
    } catch (error) {
      console.error("Failed to focus dashboard:", error);
      window.location.href = "/dashboard";
    }
  };

  return (
    <ErrorBoundary
      fallbackRender={() => {
        return <ErrorLayout isCompact />;
      }}
      resetKeys={["app-error"]}
      onReset={() => {
        console.log("Reset");
      }}
    >
      <div
        className={`w-screen h-screen flex overflow-hidden justify-center items-start ${
          isHidden ? "hidden pointer-events-none" : ""
        }`}
      >
        <Card className="w-full flex flex-row items-center gap-2 p-2">
          <div className="w-full flex flex-row gap-2 items-center">
            <Completion isHidden={isHidden} />
            <Button
              size={"icon"}
              className="cursor-pointer"
              title="Open Dashboard"
              onClick={focusDashboard}
            >
              <SparklesIcon className="h-4 w-4" />
            </Button>
          </div>
          <DragButton />
        </Card>
      </div>
    </ErrorBoundary>
  );
};

export default App;
