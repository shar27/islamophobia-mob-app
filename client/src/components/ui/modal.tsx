import { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { X } from "lucide-react";

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  children: ReactNode;
  title?: string;
  subtitle?: string;
  className?: string;
}

export function Modal({
  isOpen,
  onClose,
  children,
  title,
  subtitle,
  className,
}: ModalProps) {
  return (
    <div
      className={cn(
        "fixed inset-0 bg-black bg-opacity-50 z-[9999] flex items-center justify-center p-4 transition-opacity duration-200",
        isOpen ? "opacity-100 pointer-events-auto" : "opacity-0 pointer-events-none"
      )}
      onMouseDown={(e) => {
        // prevent backdrop from stealing focus
        if (e.target === e.currentTarget) {
          console.log("Backdrop clicked");
          onClose();
        }
      }}
    >

      <div
        className={cn(
          "bg-white rounded-xl shadow-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto transition-transform duration-200",
          isOpen ? "scale-100" : "scale-95",
          className
        )}
        onClick={(e) => e.stopPropagation()}
      >
        {(title || subtitle) && (
          <div className="p-6 border-b border-gray-200">
            <div className="flex justify-between items-center">
              {title && (
                <h2 className="text-xl font-semibold text-gray-900">{title}</h2>
              )}
              <button
                type="button"
                onClick={onClose}
                className="text-gray-400 hover:text-gray-600 transition-colors"
              >
                <X className="h-6 w-6" />
              </button>
            </div>
            {subtitle && (
              <p className="text-sm text-gray-600 mt-2">{subtitle}</p>
            )}
          </div>
        )}
        <div className="p-6">{children}</div>
      </div>
    </div>
  );
}
