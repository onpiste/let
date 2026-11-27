import { t } from "@onpiste/i18n";
import { type DomainPrompt, generalSettingsStore } from "@onpiste/storage";
import { Button } from "@workspace/ui/components/button";
import { Switch } from "@workspace/ui/components/switch";
import { Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

interface DomainPromptsManagerProps {
  isDarkMode: boolean;
}

export const DomainPromptsManager = ({ isDarkMode }: DomainPromptsManagerProps) => {
  const [domainPrompts, setDomainPrompts] = useState<DomainPrompt[]>([]);
  const [newDomain, setNewDomain] = useState("");
  const [newPrompt, setNewPrompt] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);

  const loadDomainPrompts = useCallback(async () => {
    const settings = await generalSettingsStore.getSettings();
    setDomainPrompts(settings.domainPrompts);
  }, []);

  useEffect(() => {
    loadDomainPrompts();
  }, [loadDomainPrompts]);

  const handleAdd = async () => {
    if (!newDomain.trim() || !newPrompt.trim()) {
      return;
    }

    await generalSettingsStore.addDomainPrompt(newDomain, newPrompt);
    await loadDomainPrompts();
    setNewDomain("");
    setNewPrompt("");
    setEditingId(null);
  };

  const handleEdit = (dp: DomainPrompt) => {
    setNewDomain(dp.domain);
    setNewPrompt(dp.prompt);
    setEditingId(dp.id);
  };

  const handleCancel = () => {
    setNewDomain("");
    setNewPrompt("");
    setEditingId(null);
  };

  const handleRemove = async (id: string) => {
    await generalSettingsStore.removeDomainPrompt(id);
    await loadDomainPrompts();
    if (editingId === id) {
      handleCancel();
    }
  };

  const handleToggle = async (id: string) => {
    await generalSettingsStore.toggleDomainPrompt(id);
    await loadDomainPrompts();
  };

  return (
    <div className={`rounded-lg border ${isDarkMode ? "border-slate-700" : "border-blue-100"} p-6`}>
      <h3 className={`mb-4 text-lg font-medium ${isDarkMode ? "text-gray-200" : "text-gray-800"}`}>
        {t("options_general_domainPrompts_title")}
      </h3>
      <p className={`mb-4 text-sm ${isDarkMode ? "text-gray-400" : "text-gray-500"}`}>
        {t("options_general_domainPrompts_desc")}
      </p>

      {/* Add/Edit Form */}
      <div className="mb-4 space-y-3">
        <input
          type="text"
          value={newDomain}
          onChange={(e) => setNewDomain(e.target.value)}
          placeholder={t("options_general_domainPrompts_domainPlaceholder")}
          className={`w-full rounded-md border px-3 py-2 text-sm ${
            isDarkMode
              ? "border-gray-600 bg-slate-700 text-white"
              : "border-gray-300 bg-white text-gray-700"
          }`}
        />
        <textarea
          value={newPrompt}
          onChange={(e) => setNewPrompt(e.target.value)}
          placeholder={t("options_general_domainPrompts_promptPlaceholder")}
          rows={3}
          className={`w-full rounded-md border px-3 py-2 text-sm ${
            isDarkMode
              ? "border-gray-600 bg-slate-700 text-white"
              : "border-gray-300 bg-white text-gray-700"
          }`}
        />
        <div className="flex gap-2">
          <Button size="sm" onClick={handleAdd} disabled={!newDomain.trim() || !newPrompt.trim()}>
            {editingId
              ? t("options_general_domainPrompts_update")
              : t("options_general_domainPrompts_add")}
          </Button>
          {editingId && (
            <Button size="sm" variant="outline" onClick={handleCancel}>
              Cancel
            </Button>
          )}
        </div>
      </div>

      {/* List of domain prompts */}
      <div className="max-h-96 space-y-2 overflow-y-auto">
        {domainPrompts.length === 0 ? (
          <p className={`text-center text-sm ${isDarkMode ? "text-gray-400" : "text-gray-500"}`}>
            {t("options_general_domainPrompts_empty")}
          </p>
        ) : (
          domainPrompts.map((dp) => (
            <div
              key={dp.id}
              className={`rounded-md border p-3 ${
                isDarkMode ? "border-slate-600 bg-slate-700" : "border-gray-200 bg-gray-50"
              }`}
            >
              <div className="mb-2 flex items-start justify-between">
                <div className="flex-1">
                  <div className="mb-1 flex items-center gap-2">
                    <span
                      className={`text-sm font-medium ${isDarkMode ? "text-gray-200" : "text-gray-700"}`}
                    >
                      {dp.domain}
                    </span>
                    <Switch
                      checked={dp.enabled}
                      onCheckedChange={() => handleToggle(dp.id)}
                      aria-label={`Toggle ${dp.domain}`}
                    />
                  </div>
                  <p className={`text-xs ${isDarkMode ? "text-gray-400" : "text-gray-500"}`}>
                    {dp.prompt.length > 100 ? `${dp.prompt.substring(0, 100)}...` : dp.prompt}
                  </p>
                </div>
                <div className="ml-2 flex gap-1">
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => handleEdit(dp)}
                    className="h-8 px-2"
                  >
                    Edit
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => handleRemove(dp.id)}
                    className="h-8 px-2 text-red-600 hover:text-red-700"
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
