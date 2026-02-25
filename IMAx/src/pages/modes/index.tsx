import { useState } from "react";
import {
  Button,
  Input,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Textarea,
  ScrollArea,
} from "@/components";
import { useModes } from "@/hooks";
import { PageLayout } from "@/layouts";
import type { QuickAction } from "@/types/modes";
import {
  PlusIcon,
  CheckCircle2,
  Trash2,
  Pencil,
  SparklesIcon,
  LayoutGrid,
  GripVertical,
  XIcon,
} from "lucide-react";

const Modes = () => {
  const {
    modes,
    selectedMode,
    selectMode,
    createMode,
    updateMode,
    deleteMode,
  } = useModes();

  const [showCreateDialog, setShowCreateDialog] = useState(false);
  const [showEditDialog, setShowEditDialog] = useState(false);
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editingModeId, setEditingModeId] = useState<string | null>(null);
  const [form, setForm] = useState<{
    name: string;
    description: string;
    quick_actions: QuickAction[];
  }>({ name: "", description: "", quick_actions: [] });

  const handleCreateEmpty = () => {
    setForm({ name: "", description: "", quick_actions: [] });
    setShowCreateDialog(true);
  };

  const handleSaveNew = async () => {
    if (!form.name.trim()) return;
    setSaving(true);
    try {
      await createMode({
        name: form.name,
        description: form.description || undefined,
        quick_actions: form.quick_actions.length > 0 ? form.quick_actions : undefined,
      });
      setShowCreateDialog(false);
      setForm({ name: "", description: "", quick_actions: [] });
    } catch (err) {
      console.error("Failed to create mode:", err);
    } finally {
      setSaving(false);
    }
  };

  const handleEditClick = (modeId: string) => {
    const mode = modes.find((m) => m.id === modeId);
    if (!mode) return;
    setEditingModeId(modeId);
    setForm({
      name: mode.name,
      description: mode.description || "",
      quick_actions: mode.quick_actions || [],
    });
    setShowEditDialog(true);
  };

  const handleSaveEdit = async () => {
    if (!editingModeId || !form.name.trim()) return;
    setSaving(true);
    try {
      const mode = modes.find((m) => m.id === editingModeId);
      if (mode?.is_built_in) {
        // Built-in: only toggle active/sort
        await updateMode(editingModeId, { is_active: mode.is_active });
      } else {
        await updateMode(editingModeId, {
          name: form.name,
          description: form.description,
          quick_actions: form.quick_actions,
        });
      }
      setShowEditDialog(false);
      setEditingModeId(null);
    } catch (err) {
      console.error("Failed to update mode:", err);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteClick = (modeId: string) => {
    setEditingModeId(modeId);
    setShowDeleteDialog(true);
  };

  const handleDeleteConfirm = async () => {
    if (!editingModeId) return;
    setSaving(true);
    try {
      await deleteMode(editingModeId);
      setShowDeleteDialog(false);
      setEditingModeId(null);
    } catch (err) {
      console.error("Failed to delete mode:", err);
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (modeId: string) => {
    const mode = modes.find((m) => m.id === modeId);
    if (!mode) return;
    await updateMode(modeId, { is_active: !mode.is_active });
  };

  const addQuickAction = () => {
    if (form.quick_actions.length >= 10) return;
    setForm((prev) => ({
      ...prev,
      quick_actions: [
        ...prev.quick_actions,
        {
          id: crypto.randomUUID(),
          label: "",
          prompt: "",
          icon: "sparkles",
        },
      ],
    }));
  };

  const updateQuickAction = (index: number, field: keyof QuickAction, value: string) => {
    setForm((prev) => ({
      ...prev,
      quick_actions: prev.quick_actions.map((qa, i) =>
        i === index ? { ...qa, [field]: value } : qa
      ),
    }));
  };

  const removeQuickAction = (index: number) => {
    setForm((prev) => ({
      ...prev,
      quick_actions: prev.quick_actions.filter((_, i) => i !== index),
    }));
  };

  return (
    <PageLayout
      title="Modes"
      description="Configure your AI assistant for different scenarios"
    >
      <div className="flex gap-6 h-[calc(100vh-12rem)]">
        {/* Left sidebar — Your Modes */}
        <div className="w-56 shrink-0 flex flex-col">
          <Button
            variant="outline"
            className="w-full mb-3 cursor-pointer"
            onClick={handleCreateEmpty}
          >
            <PlusIcon className="size-4 mr-2" />
            New Mode
          </Button>

          <ScrollArea className="flex-1">
            <div className="space-y-1 pr-2">
              {modes.map((mode) => {
                const isSelected = selectedMode.id === mode.id;
                return (
                  <div
                    key={mode.id}
                    className={`group flex items-center justify-between rounded-lg px-3 py-2.5 text-sm cursor-pointer transition-colors ${
                      isSelected
                        ? "bg-primary/10 text-primary font-medium"
                        : "hover:bg-muted/50 text-foreground/80"
                    } ${!mode.is_active ? "opacity-50" : ""}`}
                    onClick={() => selectMode(mode.id)}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      {mode.is_built_in ? (
                        <LayoutGrid className="size-4 shrink-0" />
                      ) : (
                        <SparklesIcon className="size-4 shrink-0" />
                      )}
                      <span className="truncate">{mode.name}</span>
                    </div>
                    <div className="flex items-center gap-1">
                      {isSelected && (
                        <CheckCircle2 className="size-4 text-primary shrink-0" />
                      )}
                      <div className="hidden group-hover:flex items-center gap-0.5">
                        <button
                          className="p-1 rounded hover:bg-accent"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleEditClick(mode.id);
                          }}
                          title={mode.is_built_in ? "Toggle active" : "Edit"}
                        >
                          <Pencil className="size-3 text-muted-foreground" />
                        </button>
                        {!mode.is_built_in && (
                          <button
                            className="p-1 rounded hover:bg-destructive/10"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeleteClick(mode.id);
                            }}
                          >
                            <Trash2 className="size-3 text-destructive" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </ScrollArea>
        </div>

        {/* Right content — Selected mode detail */}
        <div className="flex-1 flex flex-col min-w-0">
          {selectedMode && (
            <div className="space-y-4">
              <div>
                <h2 className="text-lg font-semibold">{selectedMode.name}</h2>
                <p className="text-sm text-muted-foreground mt-1">
                  {selectedMode.description || "No description"}
                </p>
                {selectedMode.is_built_in && (
                  <span className="inline-flex items-center gap-1 mt-2 px-2 py-0.5 text-xs rounded-full bg-blue-500/10 text-blue-400">
                    <LayoutGrid className="size-3" /> Built-in
                  </span>
                )}
              </div>

              {selectedMode.quick_actions?.length > 0 && (
                <div>
                  <h3 className="text-sm font-medium mb-2">Quick Actions</h3>
                  <div className="space-y-2">
                    {selectedMode.quick_actions.map((qa: QuickAction) => (
                      <div
                        key={qa.id}
                        className="flex items-start gap-3 p-3 rounded-lg border border-border bg-muted/20"
                      >
                        <GripVertical className="size-4 text-muted-foreground mt-0.5 shrink-0" />
                        <div className="min-w-0 flex-1">
                          <div className="font-medium text-sm">{qa.label}</div>
                          <div className="text-xs text-muted-foreground mt-1 line-clamp-2">
                            {qa.prompt}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex gap-2 pt-2">
                {!selectedMode.is_built_in && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handleEditClick(selectedMode.id)}
                  >
                    <Pencil className="size-3.5 mr-1.5" /> Edit
                  </Button>
                )}
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handleToggleActive(selectedMode.id)}
                >
                  {selectedMode.is_active ? "Disable" : "Enable"}
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Create Mode Dialog */}
      <Dialog open={showCreateDialog} onOpenChange={setShowCreateDialog}>
        <DialogContent className="sm:max-w-[600px] max-h-[85vh] flex flex-col p-0">
          <DialogHeader className="mt-4 px-6 shrink-0">
            <DialogTitle>Create New Mode</DialogTitle>
            <DialogDescription>
              Define a custom AI behavior with optional quick action buttons.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4 px-6 overflow-y-auto flex-1">
            <div className="space-y-2">
              <label className="text-sm font-medium">Name</label>
              <Input
                placeholder="e.g., Code Review, Customer Support..."
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                disabled={saving}
                className="h-11"
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Description</label>
              <Textarea
                placeholder="Brief description of what this mode does..."
                className="min-h-[80px] max-h-[200px] resize-none"
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                disabled={saving}
              />
            </div>
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-sm font-medium">Quick Actions</label>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={addQuickAction}
                  disabled={form.quick_actions.length >= 10}
                >
                  <PlusIcon className="size-3.5 mr-1" /> Add
                </Button>
              </div>
              {form.quick_actions.map((qa, i) => (
                <div key={qa.id} className="flex items-start gap-2 p-3 rounded-lg border border-border">
                  <div className="flex-1 space-y-2">
                    <Input
                      placeholder="Button label"
                      value={qa.label}
                      onChange={(e) => updateQuickAction(i, "label", e.target.value)}
                      disabled={saving}
                      className="h-8 text-sm"
                    />
                    <Textarea
                      placeholder="Prompt to send when clicked..."
                      value={qa.prompt}
                      onChange={(e) => updateQuickAction(i, "prompt", e.target.value)}
                      disabled={saving}
                      className="min-h-[60px] text-sm resize-none"
                    />
                  </div>
                  <button
                    className="p-1 rounded hover:bg-destructive/10"
                    onClick={() => removeQuickAction(i)}
                  >
                    <XIcon className="size-3.5 text-muted-foreground" />
                  </button>
                </div>
              ))}
              <p className="text-xs text-muted-foreground/70">
                Quick actions appear as shortcut buttons in the overlay bar (max 10)
              </p>
            </div>
          </div>
          <DialogFooter className="px-6 pb-6 shrink-0">
            <Button
              variant="outline"
              onClick={() => setShowCreateDialog(false)}
              disabled={saving}
            >
              Cancel
            </Button>
            <Button
              onClick={handleSaveNew}
              disabled={!form.name.trim() || saving}
            >
              {saving ? (
                <>
                  <SparklesIcon className="h-4 w-4 animate-pulse" />
                  Creating...
                </>
              ) : (
                "Create"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit Mode Dialog */}
      <Dialog open={showEditDialog} onOpenChange={setShowEditDialog}>
        <DialogContent className="sm:max-w-[600px] max-h-[85vh] flex flex-col p-0">
          <DialogHeader className="mt-4 px-6 shrink-0">
            <DialogTitle>Edit Mode</DialogTitle>
            <DialogDescription>
              {modes.find((m) => m.id === editingModeId)?.is_built_in
                ? "Built-in modes can only be enabled/disabled."
                : "Update this mode's name, description, and quick actions."}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4 px-6 overflow-y-auto flex-1">
            {!modes.find((m) => m.id === editingModeId)?.is_built_in && (
              <>
                <div className="space-y-2">
                  <label className="text-sm font-medium">Name</label>
                  <Input
                    placeholder="Mode name"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    disabled={saving}
                    className="h-11"
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-medium">Description</label>
                  <Textarea
                    placeholder="Description..."
                    className="min-h-[80px] max-h-[200px] resize-none"
                    value={form.description}
                    onChange={(e) => setForm({ ...form, description: e.target.value })}
                    disabled={saving}
                  />
                </div>
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-sm font-medium">Quick Actions</label>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={addQuickAction}
                      disabled={form.quick_actions.length >= 10}
                    >
                      <PlusIcon className="size-3.5 mr-1" /> Add
                    </Button>
                  </div>
                  {form.quick_actions.map((qa, i) => (
                    <div key={qa.id} className="flex items-start gap-2 p-3 rounded-lg border border-border">
                      <div className="flex-1 space-y-2">
                        <Input
                          placeholder="Button label"
                          value={qa.label}
                          onChange={(e) => updateQuickAction(i, "label", e.target.value)}
                          disabled={saving}
                          className="h-8 text-sm"
                        />
                        <Textarea
                          placeholder="Prompt to send when clicked..."
                          value={qa.prompt}
                          onChange={(e) => updateQuickAction(i, "prompt", e.target.value)}
                          disabled={saving}
                          className="min-h-[60px] text-sm resize-none"
                        />
                      </div>
                      <button
                        className="p-1 rounded hover:bg-destructive/10"
                        onClick={() => removeQuickAction(i)}
                      >
                        <XIcon className="size-3.5 text-muted-foreground" />
                      </button>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
          <DialogFooter className="px-6 pb-6 shrink-0">
            <Button
              variant="outline"
              onClick={() => setShowEditDialog(false)}
              disabled={saving}
            >
              Cancel
            </Button>
            <Button
              onClick={handleSaveEdit}
              disabled={!form.name.trim() || saving}
            >
              {saving ? "Updating..." : "Update"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirm Dialog */}
      <Dialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
        <DialogContent showCloseButton={false}>
          <DialogHeader>
            <DialogTitle>Delete Mode</DialogTitle>
            <DialogDescription>
              Are you sure? This will permanently delete this mode and its
              quick actions.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setShowDeleteDialog(false)}
              disabled={saving}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={handleDeleteConfirm}
              disabled={saving}
            >
              {saving ? "Deleting..." : "Delete"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PageLayout>
  );
};

export default Modes;
