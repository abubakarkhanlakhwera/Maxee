import { useTheme } from "@/contexts";
import { Header, Label, Slider, Button } from "@/components";
import { SunIcon } from "lucide-react";

export const Theme = () => {
  const { transparency, onSetTransparency } = useTheme();

  return (
    <div id="theme" className="relative space-y-3">
      <Header
        title="Theme Customization"
        description="Personalize your experience with custom theme and transparency settings"
        isMainTitle
      />

      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div>
              <Label className="text-sm font-medium flex items-center gap-2">
                <SunIcon className="h-4 w-4" />
                Light Mode
              </Label>
              <p className="text-xs text-muted-foreground mt-1">
                Main app pages always use the white theme. Overlay windows keep their separate overlay style.
              </p>
            </div>
          </div>
          <Button variant="outline" size="icon" disabled aria-label="Light theme locked">
            <SunIcon className="h-[1.2rem] w-[1.2rem]" />
          </Button>
        </div>
      </div>

      <div className="space-y-2">
        <Header
          title="Window Transparency"
          description="Adjust the transparency level of the application window"
        />
        <div className="space-y-3">
          <div className="flex items-center gap-4 mt-4">
            <Slider
              value={[transparency]}
              onValueChange={(value: number[]) => onSetTransparency(value[0])}
              min={0}
              max={100}
              step={1}
              className="flex-1"
            />
          </div>
          <p className="text-xs text-muted-foreground/70">
            Tip: Higher transparency lets you see through the window. Changes apply immediately.
          </p>
        </div>
      </div>
    </div>
  );
};
