// The caller owns layout and any additional actions in the group.
export function ReplyButtons({options, disabled, onSelect, className}: {
  options: readonly string[];
  disabled: boolean;
  onSelect: (text: string) => void;
  className?: string;
}) {
  return options.map(option =>
    <button key={option} className={className} type="button" disabled={disabled}
      onClick={() => onSelect(option)}>{option}</button>);
}
