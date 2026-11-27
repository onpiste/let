import type { ChatMessage } from "@onpiste/storage";
import { Alert, AlertDescription } from "@workspace/ui/components/alert";
import { Button } from "@workspace/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@workspace/ui/components/dialog";
import { Input } from "@workspace/ui/components/input";
import { Label } from "@workspace/ui/components/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@workspace/ui/components/select";
import { AlertTriangle, Calendar, Check, Clock } from "lucide-react";
import { useState } from "react";

interface ConvertToJobButtonProps {
  sessionId: string;
  messages: ChatMessage[];
  tabId?: number;
  selectedTabIds?: number[];
  isDarkMode?: boolean;
}

interface CronPreset {
  name: string;
  expression: string;
  description: string;
  category: string;
}

export function ConvertToJobButton({
  sessionId,
  messages,
  tabId,
  selectedTabIds,
  isDarkMode = false,
}: ConvertToJobButtonProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState<string>("");
  const [presets, setPresets] = useState<CronPreset[]>([]);

  const [formData, setFormData] = useState({
    jobName: "",
    cronExpression: "",
    selectedPreset: "",
  });

  const [cronValidation, setCronValidation] = useState<{
    isValid: boolean;
    humanReadable?: string;
    warnings?: string[];
  } | null>(null);

  const loadPresets = async () => {
    try {
      const response = await sendMessage({
        type: "SCHEDULER_GET_CRON_PRESETS",
        requestId: generateRequestId(),
      });

      if (response.success && response.presets) {
        setPresets(response.presets);
      }
    } catch (err) {
      console.error("Load presets error:", err);
    }
  };

  const validateCron = async (expression: string) => {
    if (!expression.trim()) {
      setCronValidation(null);
      return;
    }

    try {
      const response = await sendMessage({
        type: "SCHEDULER_VALIDATE_CRON",
        expression,
        requestId: generateRequestId(),
      });

      if (response.success) {
        setCronValidation({
          isValid: response.isValid || false,
          humanReadable: response.humanReadable,
          warnings: response.warnings,
        });
      }
    } catch (err) {
      console.error("Validate cron error:", err);
    }
  };

  const handleOpen = () => {
    setIsOpen(true);
    setError("");
    setSuccess(false);

    // Generate default job name from the last user message
    const lastUserMessage = [...messages]
      .reverse()
      .find((msg) => msg.actor === "user" && msg.content.trim());

    if (lastUserMessage) {
      const content = lastUserMessage.content.trim();
      const jobName = content.length > 50 ? `${content.substring(0, 50)}...` : content;
      setFormData((prev) => ({ ...prev, jobName }));
    }

    loadPresets();
  };

  const handlePresetSelect = (presetName: string) => {
    const preset = presets.find((p) => p.name === presetName);
    if (preset) {
      setFormData((prev) => ({
        ...prev,
        cronExpression: preset.expression,
        selectedPreset: presetName,
      }));
      validateCron(preset.expression);
    }
  };

  const handleCronChange = (expression: string) => {
    setFormData((prev) => ({ ...prev, cronExpression: expression, selectedPreset: "" }));
    validateCron(expression);
  };

  const handleSubmit = async () => {
    if (!formData.jobName.trim() || !formData.cronExpression.trim()) {
      setError("Job name and schedule are required");
      return;
    }

    if (!cronValidation?.isValid) {
      setError("Please enter a valid cron expression");
      return;
    }

    setLoading(true);
    setError("");

    try {
      const response = await sendMessage({
        type: "SCHEDULER_CONVERT_CHAT_TO_JOB",
        sessionId,
        messages,
        tabId,
        selectedTabIds,
        jobName: formData.jobName,
        cronExpression: formData.cronExpression,
        requestId: generateRequestId(),
      });

      if (response.success) {
        setSuccess(true);
        setTimeout(() => {
          setIsOpen(false);
          setSuccess(false);
          resetForm();
        }, 2000);
      } else {
        setError(response.error || "Failed to create scheduled job");
      }
    } catch (err) {
      setError("Failed to create scheduled job");
      console.error("Convert to job error:", err);
    } finally {
      setLoading(false);
    }
  };

  const resetForm = () => {
    setFormData({
      jobName: "",
      cronExpression: "",
      selectedPreset: "",
    });
    setCronValidation(null);
  };

  const sendMessage = async (message: any): Promise<any> => {
    return new Promise((resolve) => {
      chrome.runtime.sendMessage(message, resolve);
    });
  };

  const generateRequestId = () => {
    return `req_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  };

  // Only show the button if there are meaningful messages
  const hasValidMessages = messages.some(
    (msg) => msg.actor === "user" && msg.content.trim().length > 0,
  );

  if (!hasValidMessages) {
    return null;
  }

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          onClick={handleOpen}
          className={`${isDarkMode ? "border-sky-700 text-sky-300 hover:bg-sky-900/50" : "border-sky-200 text-sky-600 hover:bg-sky-50"}`}
        >
          <Calendar className="w-4 h-4 mr-2" />
          Schedule Task
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center">
            <Clock className="w-5 h-5 mr-2" />
            Convert to Scheduled Job
          </DialogTitle>
        </DialogHeader>

        {success ? (
          <div className="text-center py-8">
            <div className="w-12 h-12 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4">
              <Check className="w-6 h-6 text-green-600" />
            </div>
            <h3 className="text-lg font-medium text-green-900 mb-2">Job Created Successfully!</h3>
            <p className="text-sm text-green-700">
              Your scheduled job has been created and will run according to the specified schedule.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="jobName">Job Name *</Label>
              <Input
                id="jobName"
                value={formData.jobName}
                onChange={(e) => setFormData((prev) => ({ ...prev, jobName: e.target.value }))}
                placeholder="Describe what this job does..."
                disabled={loading}
              />
            </div>

            <div className="space-y-2">
              <Label>Schedule *</Label>
              <Select
                value={formData.selectedPreset}
                onValueChange={handlePresetSelect}
                disabled={loading}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Choose a schedule preset..." />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Every hour">Every hour</SelectItem>
                  <SelectItem value="Daily at 9 AM">Daily at 9 AM</SelectItem>
                  <SelectItem value="Daily at 6 PM">Daily at 6 PM</SelectItem>
                  <SelectItem value="Weekly on Monday">Weekly on Monday</SelectItem>
                  <SelectItem value="Weekdays only">Weekdays only</SelectItem>
                  <SelectItem value="Monthly on 1st">Monthly on 1st</SelectItem>
                  {presets.map((preset) => (
                    <SelectItem key={preset.name} value={preset.name}>
                      {preset.name} - {preset.description}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <div className="space-y-2">
                <Label htmlFor="cron">Custom Schedule (Cron Expression)</Label>
                <Input
                  id="cron"
                  value={formData.cronExpression}
                  onChange={(e) => handleCronChange(e.target.value)}
                  placeholder="0 9 * * 1 (Every Monday at 9 AM)"
                  className={cronValidation && !cronValidation.isValid ? "border-destructive" : ""}
                  disabled={loading}
                />
                {cronValidation && (
                  <div className="text-xs">
                    {cronValidation.isValid ? (
                      <div className="text-green-600 flex items-center">
                        <Check className="w-3 h-3 mr-1" />
                        {cronValidation.humanReadable}
                      </div>
                    ) : (
                      <div className="text-destructive flex items-center">
                        <AlertTriangle className="w-3 h-3 mr-1" />
                        Invalid cron expression
                      </div>
                    )}
                    {cronValidation.warnings && cronValidation.warnings.length > 0 && (
                      <div className="text-yellow-600 mt-1 flex items-center">
                        <AlertTriangle className="w-3 h-3 mr-1" />
                        {cronValidation.warnings.join(", ")}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            <div className="bg-blue-50 border border-blue-200 rounded-md p-3">
              <div className="text-sm text-blue-800">
                <div className="font-medium mb-1">This job will:</div>
                <ul className="text-xs space-y-1 text-blue-700">
                  <li>• Execute the same task from this conversation</li>
                  {tabId && <li>• Run on the same tab where it was created</li>}
                  {selectedTabIds && selectedTabIds.length > 0 && (
                    <li>• Include context from {selectedTabIds.length} selected tabs</li>
                  )}
                  <li>• Use your current agent and model settings</li>
                </ul>
              </div>
            </div>

            {error && (
              <Alert>
                <AlertTriangle className="h-4 w-4" />
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}

            <div className="flex justify-end space-x-2">
              <Button variant="outline" onClick={() => setIsOpen(false)} disabled={loading}>
                Cancel
              </Button>
              <Button
                onClick={handleSubmit}
                disabled={!cronValidation?.isValid || !formData.jobName.trim() || loading}
              >
                {loading ? "Creating..." : "Create Scheduled Job"}
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
