import { useRef } from "react";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Button, ScrollArea } from "@/components";
import {
  PaperclipIcon,
  XIcon,
  PlusIcon,
  TrashIcon,
  FileTextIcon,
  FileSpreadsheetIcon,
  PresentationIcon,
  FileCodeIcon,
  FileIcon,
} from "lucide-react";
import { UseCompletionReturn } from "@/types";
import { MAX_FILES, FILE_INPUT_ACCEPT, formatFileSize } from "@/config";

/** Pick the right icon + color for a file type */
function getFileVisuals(mime: string) {
  if (mime.startsWith("image/")) return { Icon: null, color: "" }; // rendered as thumbnail
  if (mime === "application/pdf") return { Icon: FileTextIcon, color: "text-red-400" };
  if (mime.includes("wordprocessingml") || mime.includes("msword") || mime === "application/rtf")
    return { Icon: FileTextIcon, color: "text-blue-400" };
  if (mime.includes("presentationml") || mime.includes("ms-powerpoint"))
    return { Icon: PresentationIcon, color: "text-orange-400" };
  if (mime.includes("spreadsheetml") || mime.includes("ms-excel") || mime === "text/csv")
    return { Icon: FileSpreadsheetIcon, color: "text-green-400" };
  if (
    mime.startsWith("text/") ||
    mime === "application/json" ||
    mime === "application/xml"
  )
    return { Icon: FileCodeIcon, color: "text-yellow-400" };
  return { Icon: FileIcon, color: "text-zinc-400" };
}

export const Files = ({
  attachedFiles,
  handleFileSelect,
  removeFile,
  onRemoveAllFiles,
  isLoading,
  isFilesPopoverOpen,
  setIsFilesPopoverOpen,
}: UseCompletionReturn) => {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleAddMoreClick = () => {
    fileInputRef.current?.click();
  };

  const canAddMore = attachedFiles.length < MAX_FILES;

  return (
    <div className="relative">
      <Popover open={isFilesPopoverOpen} onOpenChange={setIsFilesPopoverOpen}>
        <PopoverTrigger asChild>
          <Button
            size="icon"
            onClick={() => {
              if (attachedFiles.length === 0) {
                fileInputRef.current?.click();
              } else {
                setIsFilesPopoverOpen?.(true);
              }
            }}
            disabled={isLoading}
            className="cursor-pointer"
            title="Attach files (images, PDF, Word, Excel, PPT, code...)"
          >
            <PaperclipIcon className="h-4 w-4" />
          </Button>
        </PopoverTrigger>

        {attachedFiles.length > 0 && (
          <div className="absolute -top-2 -right-2 bg-primary-foreground text-primary rounded-full h-5 w-5 flex border border-primary items-center justify-center text-xs font-medium">
            {attachedFiles.length}
          </div>
        )}

        {attachedFiles.length > 0 && (
          <PopoverContent
            align="end"
            side="bottom"
            className="w-screen p-0 border shadow-lg overflow-hidden"
            sideOffset={8}
          >
            <div className="flex items-center justify-between px-4 py-2 border-b bg-muted/30">
              <h3 className="font-semibold text-sm select-none">
                Attached Files ({attachedFiles.length}/{MAX_FILES})
              </h3>
              <Button
                size="icon"
                variant="ghost"
                onClick={() => setIsFilesPopoverOpen?.(false)}
                className="cursor-pointer"
                title="Close"
              >
                <XIcon className="h-4 w-4" />
              </Button>
            </div>

            <ScrollArea className="p-4 h-[calc(100vh-11rem)]">
              <div
                className={`gap-3 ${
                  attachedFiles.length <= 2
                    ? "flex flex-col"
                    : "grid grid-cols-2"
                }`}
              >
                {attachedFiles.map((file) => {
                  const { Icon, color } = getFileVisuals(file.type);
                  const isImage = file.type.startsWith("image/");

                  return (
                    <div
                      key={file.id}
                      className="relative group border rounded-lg overflow-hidden bg-muted/20"
                    >
                      {isImage ? (
                        <img
                          src={`data:${file.type};base64,${file.base64}`}
                          alt={file.name}
                          className="w-full object-cover h-full"
                        />
                      ) : (
                        <div className="flex flex-col items-center justify-center py-8 px-4">
                          {Icon && <Icon className={`size-10 ${color}`} />}
                          <span className="mt-2 text-xs text-muted-foreground text-center truncate max-w-full">
                            {file.name.split(".").pop()?.toUpperCase()}
                          </span>
                        </div>
                      )}

                      <div className="absolute bottom-0 left-0 right-0 bg-black/70 text-white p-2 text-xs">
                        <div className="truncate font-medium">{file.name}</div>
                        <div className="text-gray-300">
                          {formatFileSize(file.size)}
                        </div>
                      </div>

                      <Button
                        size="icon"
                        variant="default"
                        className="absolute top-2 right-2 h-6 w-6 cursor-pointer"
                        onClick={() => removeFile(file.id)}
                        title="Remove file"
                      >
                        <XIcon className="h-3 w-3" />
                      </Button>
                    </div>
                  );
                })}
              </div>
            </ScrollArea>

            <div className="sticky bottom-0 border-t bg-background p-3 flex flex-row gap-2">
              <Button
                onClick={handleAddMoreClick}
                disabled={!canAddMore || isLoading}
                className="w-2/4"
                variant="outline"
              >
                <PlusIcon className="h-4 w-4 mr-2" />
                Add More {!canAddMore && `(${MAX_FILES} max)`}
              </Button>
              <Button
                className="w-2/4"
                variant="destructive"
                onClick={onRemoveAllFiles}
              >
                <TrashIcon className="h-4 w-4 mr-2" />
                Remove All
              </Button>
            </div>
          </PopoverContent>
        )}
      </Popover>

      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept={FILE_INPUT_ACCEPT}
        onChange={handleFileSelect}
        className="hidden"
      />
    </div>
  );
};
