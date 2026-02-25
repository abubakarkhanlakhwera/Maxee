import { useNavigate, useLocation } from "react-router-dom";
import { useAuthContext } from "@/contexts/auth.context";
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui";
import {
  Settings,
  LogOut,
  Cloud,
  User,
} from "lucide-react";

const getInitials = (name?: string, email?: string): string => {
  if (name) {
    const parts = name.trim().split(/\s+/);
    if (parts.length >= 2) {
      return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
    }
    return name.slice(0, 2).toUpperCase();
  }
  if (email) {
    return email.slice(0, 2).toUpperCase();
  }
  return "U";
};

export const ProfileAvatar = ({
  size = "md",
  showDropdown = true,
}: {
  size?: "sm" | "md" | "lg";
  showDropdown?: boolean;
}) => {
  const { session, logout } = useAuthContext();
  const navigate = useNavigate();
  const location = useLocation();

  const sizeClasses = {
    sm: "size-7",
    md: "size-8",
    lg: "size-10",
  };

  const handleLogout = async () => {
    await logout();
    navigate("/auth");
  };

  const initials = getInitials(session?.fullName, session?.email);

  // Simple avatar without dropdown — used in sidebar bottom
  if (!showDropdown) {
    return (
      <Avatar className={sizeClasses[size]}>
        {session?.avatarUrl && (
          <AvatarImage
            src={session.avatarUrl}
            alt={session?.fullName || session?.email || "Profile"}
          />
        )}
        <AvatarFallback className="text-[10px]">
          {initials}
        </AvatarFallback>
      </Avatar>
    );
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button className="rounded-full ring-offset-background transition-opacity hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 cursor-pointer">
          <Avatar className={sizeClasses[size]}>
            {session?.avatarUrl && (
              <AvatarImage
                src={session.avatarUrl}
                alt={session?.fullName || session?.email || "Profile"}
              />
            )}
            <AvatarFallback className="text-[10px]">
              {initials}
            </AvatarFallback>
          </Avatar>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel className="font-normal">
          <div className="flex flex-col space-y-1">
            {session?.fullName && (
              <p className="text-sm font-medium leading-none">
                {session.fullName}
              </p>
            )}
            <p className="text-xs leading-none text-muted-foreground">
              {session?.email || "Not signed in"}
            </p>
          </div>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onClick={() => navigate("/settings")}
          className={
            location.pathname === "/settings"
              ? "bg-accent text-accent-foreground"
              : ""
          }
        >
          <Settings className="mr-2 size-4" />
          Settings
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={() => navigate("/settings")}
        >
          <Cloud className="mr-2 size-4" />
          Cloud Sync
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={() => navigate("/profile")}
          className={
            location.pathname === "/profile"
              ? "bg-accent text-accent-foreground"
              : ""
          }
        >
          <User className="mr-2 size-4" />
          Profile
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onClick={handleLogout}
          className="text-destructive focus:text-destructive"
        >
          <LogOut className="mr-2 size-4" />
          Sign Out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};
