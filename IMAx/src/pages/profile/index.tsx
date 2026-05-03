import { useState, useEffect, useRef } from "react";
import { PageLayout } from "@/layouts";
import {
  Card,
  Button,
  Input,
  Label,
  Avatar,
  AvatarImage,
  AvatarFallback,
} from "@/components";
import { Header } from "@/components";
import { ImageCropDialog } from "@/components/ImageCropDialog";
import { useAuthContext } from "@/contexts";
import { usePromoAccess } from "@/hooks";
import {
  fetchProfile,
  updateProfile as apiUpdateProfile,
  uploadAvatar,
  fetchConversations,
  fetchTraces,
} from "@/lib/api";
import {
  Camera,
  Save,
  Loader2,
  KeyRound,
  User,
  Mail,
  Building2,
  Briefcase,
  Phone,
  MapPin,
  Globe,
  LogOut,
  Trash2,
} from "lucide-react";
import { useNavigate } from "react-router-dom";

const getInitials = (name?: string, email?: string): string => {
  if (name) {
    const parts = name.trim().split(/\s+/);
    if (parts.length >= 2) {
      return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
    }
    return name.slice(0, 2).toUpperCase();
  }
  if (email) return email.slice(0, 2).toUpperCase();
  return "U";
};

interface ProfileFormData {
  full_name: string;
  email: string;
  bio: string;
  company: string;
  job_title: string;
  phone: string;
  location: string;
  website: string;
}

interface ConversationItem {
  id: string;
  title?: string;
  updated_at?: string;
}

interface TraceItem {
  id: string;
  provider_key?: string;
  model?: string;
  total_cost_usd?: number;
  created_at?: string;
  status?: string;
}

const Profile = () => {
  const { session, logout, updateSession } = useAuthContext();
  const navigate = useNavigate();
  const { hasAccess: hasPromoAccess, loading: promoLoading } = usePromoAccess();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedMessage, setSavedMessage] = useState("");
  const [avatarPreview, setAvatarPreview] = useState<string>("");
  const [cropDialogOpen, setCropDialogOpen] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [recentConversations, setRecentConversations] = useState<ConversationItem[]>([]);
  const [recentTraces, setRecentTraces] = useState<TraceItem[]>([]);
  const [activityError, setActivityError] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [form, setForm] = useState<ProfileFormData>({
    full_name: "",
    email: "",
    bio: "",
    company: "",
    job_title: "",
    phone: "",
    location: "",
    website: "",
  });

  // Load profile on mount
  useEffect(() => {
    let active = true;

    const loadProfile = async () => {
      setLoading(true);
      try {
        const profile = await fetchProfile();

        if (!active) return;

        setForm({
          full_name: profile.full_name || session?.fullName || "",
          email: profile.email || session?.email || "",
          bio: profile.bio || "",
          company: profile.company || "",
          job_title: profile.job_title || "",
          phone: profile.phone || "",
          location: profile.location || "",
          website: profile.website || "",
        });

        // Set avatar: prefer local base64, then Google avatar
        if (profile.avatar_base64) {
          setAvatarPreview(profile.avatar_base64);
        } else if (profile.avatar_url) {
          setAvatarPreview(profile.avatar_url);
        } else if (session?.avatarUrl) {
          setAvatarPreview(session.avatarUrl);
        }

        if (!promoLoading && hasPromoAccess) {
          const [conversationsRes, tracesRes] = await Promise.all([
            fetchConversations({ limit: 5, offset: 0 }),
            fetchTraces({ limit: 5, offset: 0 }),
          ]);
          if (!active) return;
          setRecentConversations((conversationsRes?.conversations || []) as ConversationItem[]);
          setRecentTraces((tracesRes?.traces || []) as TraceItem[]);
          setActivityError("");
        } else {
          setRecentConversations([]);
          setRecentTraces([]);
          setActivityError("");
        }
      } catch {
        if (!active) return;
        // If backend is down, use session data
        setForm((prev) => ({
          ...prev,
          full_name: session?.fullName || "",
          email: session?.email || "",
        }));
        if (hasPromoAccess && !promoLoading) {
          setActivityError("Could not load recent chats and traces right now.");
        } else {
          setActivityError("");
        }
        if (session?.avatarUrl) {
          setAvatarPreview(session.avatarUrl);
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    loadProfile();
    return () => {
      active = false;
    };
  }, [hasPromoAccess, promoLoading, session?.fullName, session?.email, session?.avatarUrl]);

  const handleChange = (
    field: keyof ProfileFormData,
    value: string,
  ) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    setSavedMessage("");
  };

  const handleSave = async () => {
    setSaving(true);
    setSavedMessage("");
    try {
      await apiUpdateProfile(form);
      // Update the auth session with new name/email
      updateSession({
        fullName: form.full_name,
        email: form.email,
      });
      setSavedMessage("Profile saved successfully!");
      setTimeout(() => setSavedMessage(""), 3000);
    } catch (err) {
      setSavedMessage("Failed to save profile");
    } finally {
      setSaving(false);
    }
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Validate file type
    if (!file.type.startsWith("image/")) {
      alert("Please select an image file");
      return;
    }

    // Max 10MB raw file
    if (file.size > 10 * 1024 * 1024) {
      alert("Image must be under 10MB");
      return;
    }

    setSelectedFile(file);
    setCropDialogOpen(true);

    // Reset input so same file can be re-selected
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleCroppedImage = async (base64: string) => {
    setCropDialogOpen(false);
    setAvatarPreview(base64);

    // Upload to backend
    try {
      await uploadAvatar(base64);
      // Also update session avatar
      updateSession({ avatarUrl: base64 });
    } catch {
      // Avatar still shown locally even if upload fails
    }
  };

  const handleRemoveAvatar = async () => {
    setAvatarPreview("");
    try {
      await uploadAvatar("");
      updateSession({ avatarUrl: "" });
    } catch {
      // Ignore
    }
  };

  const handleLogout = async () => {
    await logout();
    navigate("/auth");
  };

  const initials = getInitials(form.full_name, form.email);

  if (loading) {
    return (
      <PageLayout title="Profile" description="Manage your profile settings">
        <div className="flex items-center justify-center py-20">
          <Loader2 className="size-6 animate-spin text-muted-foreground" />
        </div>
      </PageLayout>
    );
  }

  return (
    <PageLayout title="Profile" description="Manage your profile settings">
      {/* Avatar Section */}
      <Card className="p-6">
        <Header
          title="Profile Photo"
          description="Upload a profile photo. It will be cropped to a circle."
          isMainTitle={false}
        />
        <div className="flex items-center gap-6 mt-4">
          <div className="relative group">
            <Avatar className="size-24 border-2 border-border">
              {avatarPreview && (
                <AvatarImage src={avatarPreview} alt="Profile" />
              )}
              <AvatarFallback className="text-2xl font-semibold">
                {initials}
              </AvatarFallback>
            </Avatar>
            <button
              onClick={() => fileInputRef.current?.click()}
              className="absolute inset-0 flex items-center justify-center rounded-full bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
            >
              <Camera className="size-6 text-white" />
            </button>
          </div>
          <div className="flex flex-col gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => fileInputRef.current?.click()}
              className="cursor-pointer"
            >
              <Camera className="size-4 mr-2" />
              Upload Photo
            </Button>
            {avatarPreview && (
              <Button
                variant="ghost"
                size="sm"
                onClick={handleRemoveAvatar}
                className="text-destructive hover:text-destructive cursor-pointer"
              >
                <Trash2 className="size-4 mr-2" />
                Remove Photo
              </Button>
            )}
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleFileSelect}
            className="hidden"
          />
        </div>
      </Card>

      {/* Personal Info Section */}
      <Card className="p-6">
        <Header
          title="Personal Information"
          description="Your basic details"
          isMainTitle={false}
        />
        <div className="grid gap-4 mt-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="full_name">Full Name</Label>
            <div className="relative">
              <User className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                id="full_name"
                value={form.full_name}
                onChange={(e) => handleChange("full_name", e.target.value)}
                placeholder="John Doe"
                className="pl-9"
              />
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="email">Email</Label>
            <div className="relative">
              <Mail className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                id="email"
                type="email"
                value={form.email}
                onChange={(e) => handleChange("email", e.target.value)}
                placeholder="you@example.com"
                className="pl-9"
              />
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="phone">Phone</Label>
            <div className="relative">
              <Phone className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                id="phone"
                value={form.phone}
                onChange={(e) => handleChange("phone", e.target.value)}
                placeholder="+1 (555) 000-0000"
                className="pl-9"
              />
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="location">Location</Label>
            <div className="relative">
              <MapPin className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                id="location"
                value={form.location}
                onChange={(e) => handleChange("location", e.target.value)}
                placeholder="San Francisco, CA"
                className="pl-9"
              />
            </div>
          </div>
        </div>
      </Card>

      {/* Professional Info Section */}
      <Card className="p-6">
        <Header
          title="Professional Details"
          description="Your work information"
          isMainTitle={false}
        />
        <div className="grid gap-4 mt-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="job_title">Job Title</Label>
            <div className="relative">
              <Briefcase className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                id="job_title"
                value={form.job_title}
                onChange={(e) => handleChange("job_title", e.target.value)}
                placeholder="Software Engineer"
                className="pl-9"
              />
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="company">Company</Label>
            <div className="relative">
              <Building2 className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                id="company"
                value={form.company}
                onChange={(e) => handleChange("company", e.target.value)}
                placeholder="Acme Inc."
                className="pl-9"
              />
            </div>
          </div>
          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="website">Website</Label>
            <div className="relative">
              <Globe className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                id="website"
                value={form.website}
                onChange={(e) => handleChange("website", e.target.value)}
                placeholder="https://yoursite.com"
                className="pl-9"
              />
            </div>
          </div>
        </div>
      </Card>

      {/* Bio Section */}
      <Card className="p-6">
        <Header
          title="About"
          description="Write a brief bio"
          isMainTitle={false}
        />
        <textarea
          value={form.bio}
          onChange={(e) => handleChange("bio", e.target.value)}
          placeholder="Tell us about yourself..."
          rows={4}
          className="mt-4 w-full rounded-lg border border-input bg-transparent px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 resize-none"
        />
      </Card>

      {/* My Data Section */}
      <Card className="p-6">
        <Header
          title="My Data (Supabase)"
          description="Your recent chats and traces/cost logs"
          isMainTitle={false}
        />
        {promoLoading ? (
          <div className="mt-4 flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" />
            Checking analytics access...
          </div>
        ) : !hasPromoAccess ? (
          <div className="mt-4 flex flex-col gap-3 rounded-lg border border-amber-500/20 bg-amber-500/10 px-4 py-3 text-sm text-amber-200">
            <div className="flex items-center gap-2 font-medium">
              <KeyRound className="size-4" />
              Analytics access required to view recent traces and cost logs.
            </div>
            <Button variant="outline" onClick={() => navigate("/settings")}>
              Open Settings
            </Button>
          </div>
        ) : (
          <>
            {activityError && (
              <p className="mt-4 text-sm text-destructive">{activityError}</p>
            )}

            <div className="mt-4 grid gap-6 lg:grid-cols-2">
              <div>
                <h3 className="text-sm font-medium">Recent Chats</h3>
                {recentConversations.length === 0 ? (
                  <p className="mt-2 text-sm text-muted-foreground">No chats yet.</p>
                ) : (
                  <ul className="mt-2 space-y-2">
                    {recentConversations.map((chat) => (
                      <li key={chat.id} className="rounded-md border border-border p-2 text-sm">
                        <p className="font-medium line-clamp-1">{chat.title || "Untitled chat"}</p>
                        <p className="mt-1 text-xs text-muted-foreground">
                          {chat.updated_at
                            ? new Date(chat.updated_at).toLocaleString()
                            : "Updated time unavailable"}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div>
                <h3 className="text-sm font-medium">Recent Traces / Cost Logs</h3>
                {recentTraces.length === 0 ? (
                  <p className="mt-2 text-sm text-muted-foreground">No traces yet.</p>
                ) : (
                  <ul className="mt-2 space-y-2">
                    {recentTraces.map((trace) => (
                      <li key={trace.id} className="rounded-md border border-border p-2 text-sm">
                        <p className="font-medium line-clamp-1">
                          {(trace.provider_key || "provider") + " / " + (trace.model || "model")}
                        </p>
                        <p className="mt-1 text-xs text-muted-foreground">
                          Cost: ${Number(trace.total_cost_usd || 0).toFixed(6)} | Status: {trace.status || "unknown"}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </>
        )}
      </Card>

      {/* Save Button */}
      <div className="flex items-center gap-4">
        <Button onClick={handleSave} disabled={saving} className="cursor-pointer">
          {saving ? (
            <Loader2 className="size-4 mr-2 animate-spin" />
          ) : (
            <Save className="size-4 mr-2" />
          )}
          Save Profile
        </Button>
        {savedMessage && (
          <span
            className={`text-sm ${
              savedMessage.includes("Failed")
                ? "text-destructive"
                : "text-green-500"
            }`}
          >
            {savedMessage}
          </span>
        )}
      </div>

      {/* Sign Out Section */}
      <div className="pt-4 border-t border-destructive/20">
        <Header
          title="Account"
          description="Sign out of your maxee account"
          isMainTitle={false}
        />
        <Button
          variant="destructive"
          className="mt-4 cursor-pointer"
          onClick={handleLogout}
        >
          <LogOut className="size-4 mr-2" />
          Sign Out
        </Button>
      </div>

      {/* Image Crop Dialog */}
      <ImageCropDialog
        open={cropDialogOpen}
        onClose={() => setCropDialogOpen(false)}
        onCrop={handleCroppedImage}
        imageFile={selectedFile}
      />
    </PageLayout>
  );
};

export default Profile;
