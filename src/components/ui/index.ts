// `components/ui` public API (Slice 8). Every surface imports components
// through this barrel — no surface imports `@radix-ui/*` directly, and no
// surface imports the `*Impl` files (those are the lazy Radix
// implementations, reachable only via their public wrapper).
export { Button } from './Button.js';
export type { ButtonProps } from './Button.js';
export { Field } from './Field.js';
export { TextInput, TextArea } from './TextInput.js';
export type { TextInputProps, TextAreaProps } from './TextInput.js';
export { Select } from './Select.js';
export type { SelectProps } from './Select.js';
export { Dialog } from './Dialog.js';
export type { DialogProps } from './Dialog.js';
export { Drawer } from './Drawer.js';
export type { DrawerProps } from './Drawer.js';
export { Switch } from './Switch.js';
export type { SwitchProps } from './Switch.js';
export { RadioGroup } from './RadioGroup.js';
export type { RadioGroupProps, RadioOption } from './RadioGroup.js';
export { DropdownMenu } from './DropdownMenu.js';
export type { DropdownMenuProps, MenuItemDef } from './DropdownMenu.js';
export { Popover } from './Popover.js';
export type { PopoverProps } from './Popover.js';
export { DatePicker } from './DatePicker.js';
export type { DatePickerProps } from './DatePicker.js';
export { ComboBox } from './ComboBox.js';
export type { ComboBoxProps } from './ComboBox.js';
export { CommandPalette } from './CommandPalette.js';
export type { CommandPaletteProps, PaletteAction, PaletteTask, PaletteProject } from './CommandPalette.js';
export { DragList } from './DragDrop.js';
export type { DragItem, DragListProps, DragRenderApi } from './DragDrop.js';
export { SortableTable } from './SortableTable.js';
export type { TableColumn, SortableTableProps } from './SortableTable.js';
export { Tabs } from './Tabs.js';
export type { TabDef, TabsProps } from './Tabs.js';

export { Tooltip } from './Tooltip.js';
