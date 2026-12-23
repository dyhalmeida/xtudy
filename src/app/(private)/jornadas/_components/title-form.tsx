import { Button } from "@/components/ui/button";
import { MAX_TITLE_LENGTH } from "@/server/application/journey-title";

export interface ITitleFormProps {
  action: (formData: FormData) => void | Promise<void>;
  /** Hidden fields that tell the action what the title belongs to. */
  fields?: Record<string, string>;
  /** Visible label of the field. */
  label: string;
  buttonLabel: string;
  defaultValue?: string;
  placeholder?: string;
  /** Unique on the page, to tie the label to the field. */
  id: string;
}

/** One text field and its button, to name or rename a Journey or a Phase. */
export function TitleForm({
  action,
  fields = {},
  label,
  buttonLabel,
  defaultValue,
  placeholder,
  id,
}: ITitleFormProps) {
  return (
    <form action={action} className="flex flex-wrap items-end gap-2">
      {Object.entries(fields).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <div className="flex min-w-48 flex-1 flex-col gap-1">
        <label htmlFor={id} className="font-medium text-sm">
          {label}
        </label>
        <input
          id={id}
          name="title"
          type="text"
          required
          maxLength={MAX_TITLE_LENGTH}
          defaultValue={defaultValue}
          placeholder={placeholder}
          autoComplete="off"
          className="h-11 rounded-lg border border-input bg-background px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
        />
      </div>
      <Button type="submit" variant="outline" size="lg" className="h-11">
        {buttonLabel}
      </Button>
    </form>
  );
}
