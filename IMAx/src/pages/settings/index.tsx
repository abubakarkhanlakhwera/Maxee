import {
  Theme,
  AlwaysOnTopToggle,
  AppIconToggle,
  AutostartToggle,
  SyncSettings,
  StealthSettings,
  PromoAccess,
} from "./components";
import { PageLayout } from "@/layouts";
import { useSettings } from "@/hooks";
import { Button, Header } from "@/components";
import { Trash2 } from "lucide-react";

const Settings = () => {
  const { handleDeleteAllChatsConfirm } = useSettings();

  return (
    <PageLayout title="Settings" description="Manage your settings">
      <Theme />
      <AutostartToggle />
      <AppIconToggle />
      <AlwaysOnTopToggle />

      {/* Stealth Mode */}
      <div className="pt-4 border-t border-border">
        <StealthSettings />
      </div>

      {/* Cloud Sync */}
      <div className="pt-4 border-t border-border">
        <SyncSettings />
      </div>

      {/* Promo Access */}
      <div className="pt-4 border-t border-border">
        <PromoAccess />
      </div>

      {/* Danger Zone */}
      <div className="space-y-3 pt-4 border-t border-destructive/20">
        <Header
          title="Danger Zone"
          description="Irreversible actions that affect your data"
          isMainTitle
        />
        <Button
          variant="destructive"
          onClick={() => {
            if (confirm("Are you sure you want to delete ALL conversations? This cannot be undone.")) {
              handleDeleteAllChatsConfirm();
            }
          }}
        >
          <Trash2 className="size-4 mr-2" />
          Delete All Conversations
        </Button>
      </div>
    </PageLayout>
  );
};

export default Settings;
