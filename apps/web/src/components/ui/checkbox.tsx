import * as React from "react";
import { cn } from "@/lib/utils";

export type CheckboxProps = Omit<React.InputHTMLAttributes<HTMLInputElement>, "type">;

// Checkbox native agar `register()` dari React Hook Form tetap berfungsi. Ukurannya
// disesuaikan untuk baris 44px saat label menjadi area kliknya.
const Checkbox = React.forwardRef<HTMLInputElement, CheckboxProps>(
  ({ className, ...props }, ref) => (
    <input
      type="checkbox"
      ref={ref}
      className={cn(
        "border-input text-primary accent-primary size-4 shrink-0 rounded border",
        className,
      )}
      {...props}
    />
  ),
);
Checkbox.displayName = "Checkbox";

export { Checkbox };
