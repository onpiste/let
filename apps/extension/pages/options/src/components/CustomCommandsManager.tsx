import { t } from "@onpiste/i18n";
import type { Mode } from "@onpiste/shared/lib/types/mode";
import { generalSettingsStore, getDefaultSummaryPrompt } from "@onpiste/storage";
import type { CustomCommand } from "@onpiste/storage/lib/services/customCommandService";
import { Button } from "@workspace/ui/components/button";
import { Checkbox } from "@workspace/ui/components/checkbox";
import { Switch } from "@workspace/ui/components/switch";
import { useEffect, useState } from "react";

interface CustomCommandsManagerProps {
  isDarkMode?: boolean;
}

interface CommandFormData {
  command: string;
  description: string;
  prompt: string;
  enabled: boolean;
  mode: Mode;
}

export const CustomCommandsManager = ({ isDarkMode = false }: CustomCommandsManagerProps) => {
  const [commands, setCommands] = useState<CustomCommand[]>([]);
  const [showAddForm, setShowAddForm] = useState(false);
  const [editingCommand, setEditingCommand] = useState<CustomCommand | null>(null);
  const [formData, setFormData] = useState<CommandFormData>({
    command: "",
    description: "",
    prompt: "",
    enabled: true,
    mode: "ask",
  });
  const [validationErrors, setValidationErrors] = useState<{
    command?: string;
    description?: string;
    prompt?: string;
  }>({});

  useEffect(() => {
    loadCommands();
  }, []);

  const loadCommands = async () => {
    try {
      const settings = await generalSettingsStore.getSettings();
      const loadedCommands = settings.customCommands;

      // Define built-in commands that should always exist
      const builtInCommands: CustomCommand[] = [
        {
          id: "insight",
          command: "@insight",
          description: "Get insight from internet",
          prompt: getDefaultSummaryPrompt(),
          enabled: true,
          createdAt: Date.now(),
          mode: "ask" as Mode,
          readonly: true,
        },
        {
          id: "summarize",
          command: "@summarize",
          description: "Summarize the context",
          prompt: getDefaultSummaryPrompt(),
          enabled: true,
          createdAt: Date.now(),
          mode: "ask" as Mode,
          readonly: true,
        },
      ];

      // Check if built-in commands exist, if not, add them
      const existingCommandIds = new Set(loadedCommands.map((cmd) => cmd.id));
      const missingBuiltInCommands = builtInCommands.filter(
        (builtIn) => !existingCommandIds.has(builtIn.id),
      );

      if (missingBuiltInCommands.length > 0) {
        // Merge missing built-in commands with existing commands
        const mergedCommands = [...missingBuiltInCommands, ...loadedCommands];
        await generalSettingsStore.updateSettings({ customCommands: mergedCommands });
        setCommands(mergedCommands);
      } else {
        setCommands(loadedCommands);
      }
    } catch (error) {
      console.error("Failed to load custom commands:", error);
    }
  };

  const updateCommands = async (newCommands: CustomCommand[]) => {
    try {
      await generalSettingsStore.updateSettings({ customCommands: newCommands });
      setCommands(newCommands);
    } catch (error) {
      console.error("Failed to update custom commands:", error);
    }
  };

  const handleAddCommand = () => {
    setFormData({
      command: "",
      description: "",
      prompt: "",
      enabled: true,
      mode: "ask",
    });
    setValidationErrors({});
    setEditingCommand(null);
    setShowAddForm(true);
  };

  const handleEditCommand = (command: CustomCommand) => {
    setFormData({
      command: command.command,
      description: command.description,
      prompt: command.prompt,
      enabled: command.enabled,
      mode: command.mode || "ask",
    });
    setValidationErrors({});
    setEditingCommand(command);
    setShowAddForm(true);
  };

  const handleDeleteCommand = async (commandId: string) => {
    const command = commands.find((cmd) => cmd.id === commandId);
    // Prevent deletion of readonly commands
    if (command?.readonly) {
      return;
    }

    if (!confirm(t("options_customCommands_deleteConfirm"))) {
      return;
    }

    const newCommands = commands.filter((cmd) => cmd.id !== commandId);
    await updateCommands(newCommands);
  };

  const handleSaveCommand = async () => {
    // Validate all fields with trim
    const trimmedCommand = formData.command.trim();
    const trimmedDescription = formData.description.trim();
    const trimmedPrompt = formData.prompt.trim();

    const errors: {
      command?: string;
      description?: string;
      prompt?: string;
    } = {};

    if (!trimmedCommand) {
      errors.command = t("options_customCommands_validation_commandRequired");
    }

    if (!trimmedDescription) {
      errors.description = t("options_customCommands_validation_descriptionRequired");
    }

    if (!trimmedPrompt) {
      errors.prompt = t("options_customCommands_validation_promptRequired");
    }

    // If there are validation errors, set them and return
    if (Object.keys(errors).length > 0) {
      setValidationErrors(errors);
      return;
    }

    // Clear validation errors on successful validation
    setValidationErrors({});

    // Save user input as-is, don't modify it
    const newCommand: CustomCommand = {
      id: editingCommand?.id || `cmd_${Date.now()}`,
      command: trimmedCommand,
      description: trimmedDescription,
      prompt: trimmedPrompt,
      enabled: formData.enabled,
      mode: formData.mode,
      createdAt: editingCommand?.createdAt || Date.now(),
    };

    let newCommands: CustomCommand[];
    if (editingCommand) {
      newCommands = commands.map((cmd) => (cmd.id === editingCommand.id ? newCommand : cmd));
    } else {
      newCommands = [...commands, newCommand];
    }

    await updateCommands(newCommands);
    setShowAddForm(false);
    setEditingCommand(null);
  };

  const handleCancel = () => {
    setShowAddForm(false);
    setEditingCommand(null);
    setValidationErrors({});
    setFormData({
      command: "",
      description: "",
      prompt: "",
      enabled: true,
      mode: "ask",
    });
  };

  const toggleCommandEnabled = async (commandId: string) => {
    const newCommands = commands.map((cmd) =>
      cmd.id === commandId ? { ...cmd, enabled: !cmd.enabled } : cmd,
    );
    await updateCommands(newCommands);
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className={`text-lg font-medium ${isDarkMode ? "text-gray-200" : "text-gray-800"}`}>
          {t("options_customCommands_title")}
        </h3>
        <Button size="sm" onClick={handleAddCommand}>
          {t("options_customCommands_add")}
        </Button>
      </div>

      {/* Commands Table */}
      <div
        className={`rounded-lg border ${isDarkMode ? "border-slate-600 bg-slate-800" : "border-gray-200 bg-white"}`}
      >
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className={`border-b ${isDarkMode ? "border-slate-600" : "border-gray-200"}`}>
                <th
                  className={`px-4 py-3 text-left text-sm font-medium ${isDarkMode ? "text-gray-300" : "text-gray-700"}`}
                >
                  {t("options_customCommands_description")}
                </th>
                <th
                  className={`px-4 py-3 text-left text-sm font-medium ${isDarkMode ? "text-gray-300" : "text-gray-700"}`}
                >
                  {t("options_customCommands_command")}
                </th>
                <th
                  className={`px-4 py-3 text-left text-sm font-medium ${isDarkMode ? "text-gray-300" : "text-gray-700"}`}
                >
                  {t("options_customCommands_mode")}
                </th>
                <th
                  className={`px-4 py-3 text-left text-sm font-medium ${isDarkMode ? "text-gray-300" : "text-gray-700"}`}
                >
                  {t("options_customCommands_enabled")}
                </th>
                <th
                  className={`px-4 py-3 text-left text-sm font-medium ${isDarkMode ? "text-gray-300" : "text-gray-700"}`}
                >
                  {t("options_customCommands_actions")}
                </th>
              </tr>
            </thead>
            <tbody>
              {commands.map((command) => (
                <tr
                  key={command.id}
                  className={`border-b ${isDarkMode ? "border-slate-700" : "border-gray-100"}`}
                >
                  <td
                    className={`px-4 py-3 text-left text-sm ${isDarkMode ? "text-gray-300" : "text-gray-600"}`}
                  >
                    {command.description}
                  </td>
                  <td
                    className={`px-4 py-3 text-left text-sm font-mono ${isDarkMode ? "text-gray-200" : "text-gray-800"}`}
                  >
                    {command.command.startsWith("@") ? command.command : `@${command.command}`}
                  </td>
                  <td
                    className={`px-4 py-3 text-left text-sm ${isDarkMode ? "text-gray-300" : "text-gray-600"}`}
                  >
                    {command.mode === "agent"
                      ? t("options_customCommands_mode_agent")
                      : command.mode === "scraper"
                        ? t("options_customCommands_mode_scraper")
                        : t("options_customCommands_mode_ask")}
                  </td>
                  <td className="px-4 py-3 text-left">
                    <Switch
                      checked={command.enabled}
                      onCheckedChange={() => toggleCommandEnabled(command.id)}
                    />
                  </td>
                  <td className="px-4 py-3 text-left">
                    <div className="flex gap-2">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => handleEditCommand(command)}
                      >
                        {t("options_customCommands_edit")}
                      </Button>
                      {!command.readonly && (
                        <Button
                          variant="destructive"
                          size="sm"
                          onClick={() => handleDeleteCommand(command.id)}
                        >
                          {t("options_customCommands_delete")}
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add/Edit Form Modal */}
      {showAddForm && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div
            className={`w-full max-w-2xl mx-4 rounded-lg border ${isDarkMode ? "border-slate-600 bg-slate-800" : "border-gray-200 bg-white"} p-6`}
          >
            <h4
              className={`mb-4 text-lg font-medium ${isDarkMode ? "text-gray-200" : "text-gray-800"}`}
            >
              {editingCommand
                ? t("options_customCommands_editShortcut")
                : t("options_customCommands_addNew")}
            </h4>

            <div className="space-y-4">
              <div>
                <label
                  className={`block text-left text-sm font-medium mb-2 ${isDarkMode ? "text-gray-300" : "text-gray-700"}`}
                >
                  {t("options_customCommands_command")}
                </label>
                <input
                  type="text"
                  value={formData.command}
                  onChange={(e) => {
                    setFormData({ ...formData, command: e.target.value });
                    // Clear error when user starts typing
                    if (validationErrors.command) {
                      setValidationErrors({ ...validationErrors, command: undefined });
                    }
                  }}
                  placeholder={"e.g., @summary"}
                  className={`w-full rounded-md border px-3 py-2 ${
                    validationErrors.command
                      ? isDarkMode
                        ? "border-red-500 bg-slate-700 text-gray-200"
                        : "border-red-500 bg-white text-gray-700"
                      : isDarkMode
                        ? "border-slate-600 bg-slate-700 text-gray-200"
                        : "border-gray-300 bg-white text-gray-700"
                  }`}
                />
                {validationErrors.command && (
                  <p className={`mt-1 text-sm ${isDarkMode ? "text-red-400" : "text-red-600"}`}>
                    {validationErrors.command}
                  </p>
                )}
              </div>

              <div>
                <label
                  className={`block text-left text-sm font-medium mb-2 ${isDarkMode ? "text-gray-300" : "text-gray-700"}`}
                >
                  Name
                </label>
                <input
                  type="text"
                  value={formData.description}
                  onChange={(e) => {
                    setFormData({ ...formData, description: e.target.value });
                    // Clear error when user starts typing
                    if (validationErrors.description) {
                      setValidationErrors({ ...validationErrors, description: undefined });
                    }
                  }}
                  placeholder={t("options_customCommands_descriptionPlaceholder")}
                  className={`w-full rounded-md border px-3 py-2 ${
                    validationErrors.description
                      ? isDarkMode
                        ? "border-red-500 bg-slate-700 text-gray-200"
                        : "border-red-500 bg-white text-gray-700"
                      : isDarkMode
                        ? "border-slate-600 bg-slate-700 text-gray-200"
                        : "border-gray-300 bg-white text-gray-700"
                  }`}
                />
                {validationErrors.description && (
                  <p className={`mt-1 text-sm ${isDarkMode ? "text-red-400" : "text-red-600"}`}>
                    {validationErrors.description}
                  </p>
                )}
              </div>

              <div>
                <label
                  className={`block text-left text-sm font-medium mb-2 ${isDarkMode ? "text-gray-300" : "text-gray-700"}`}
                >
                  {t("options_customCommands_prompt")}
                </label>
                <textarea
                  value={formData.prompt}
                  onChange={(e) => {
                    setFormData({ ...formData, prompt: e.target.value });
                    // Clear error when user starts typing
                    if (validationErrors.prompt) {
                      setValidationErrors({ ...validationErrors, prompt: undefined });
                    }
                  }}
                  placeholder={t("options_customCommands_promptPlaceholder")}
                  rows={4}
                  className={`w-full rounded-md border px-3 py-2 ${
                    validationErrors.prompt
                      ? isDarkMode
                        ? "border-red-500 bg-slate-700 text-gray-200"
                        : "border-red-500 bg-white text-gray-700"
                      : isDarkMode
                        ? "border-slate-600 bg-slate-700 text-gray-200"
                        : "border-gray-300 bg-white text-gray-700"
                  }`}
                />
                {validationErrors.prompt && (
                  <p className={`mt-1 text-sm ${isDarkMode ? "text-red-400" : "text-red-600"}`}>
                    {validationErrors.prompt}
                  </p>
                )}
              </div>

              <div>
                <label
                  className={`block text-left text-sm font-medium mb-2 ${isDarkMode ? "text-gray-300" : "text-gray-700"}`}
                >
                  {t("options_customCommands_mode")}
                </label>
                <select
                  value={formData.mode}
                  onChange={(e) => setFormData({ ...formData, mode: e.target.value as Mode })}
                  className={`w-full rounded-md border px-3 py-2 ${
                    isDarkMode
                      ? "border-slate-600 bg-slate-700 text-gray-200"
                      : "border-gray-300 bg-white text-gray-700"
                  }`}
                >
                  <option value="ask">{t("options_customCommands_mode_ask")}</option>
                  <option value="agent">{t("options_customCommands_mode_agent")}</option>
                  <option value="scraper">{t("options_customCommands_mode_scraper")}</option>
                </select>
              </div>

              <div className="flex items-center gap-2">
                <Checkbox
                  id="enabled"
                  checked={formData.enabled}
                  onCheckedChange={(checked: boolean) =>
                    setFormData({ ...formData, enabled: checked })
                  }
                />
                <label
                  htmlFor="enabled"
                  className={`text-sm ${isDarkMode ? "text-gray-300" : "text-gray-700"}`}
                >
                  {t("options_customCommands_enabled")}
                </label>
              </div>
            </div>

            <div className="flex justify-between items-center gap-3 mt-6">
              <div>
                {editingCommand?.readonly && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setFormData({ ...formData, prompt: getDefaultSummaryPrompt() });
                    }}
                  >
                    Reset to Default
                  </Button>
                )}
              </div>
              <div className="flex gap-3">
                <Button size="sm" variant="secondary" onClick={handleCancel}>
                  {t("options_customCommands_cancel")}
                </Button>
                <Button size="sm" onClick={handleSaveCommand}>
                  {t("options_customCommands_save")}
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
