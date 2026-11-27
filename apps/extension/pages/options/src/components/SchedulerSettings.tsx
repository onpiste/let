import { Alert, AlertDescription } from "@workspace/ui/components/alert";
import { Badge } from "@workspace/ui/components/badge";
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
import { Toaster } from "@workspace/ui/components/sonner";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@workspace/ui/components/table";
import { Textarea } from "@workspace/ui/components/textarea";
import {
  AlertTriangle,
  Clock,
  Edit2,
  Play,
  Plus,
  ToggleLeft,
  ToggleRight,
  Trash2,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";

// Import types from the scheduler module instead of redefining them
interface ScheduledJob {
  id: string;
  name: string;
  description?: string;
  cronExpression: string;
  task: string;
  isActive: boolean;
  createdAt: number;
  lastRunAt?: number;
  nextRunAt?: number;
  runCount: number;
  sourceType: "chat" | "manual";
}

interface CronValidationResult {
  isValid: boolean;
  humanReadable?: string;
  warnings?: string[];
  suggestions?: string[];
}

interface FormData {
  name: string;
  description: string;
  task: string;
  cronExpression: string;
  selectedPreset: string;
}

interface SendMessageResponse {
  success: boolean;
  error?: string;
  jobs?: ScheduledJob[];
  job?: ScheduledJob;
  presets?: CronPreset[];
  isValid?: boolean;
  humanReadable?: string;
  warnings?: string[];
  suggestions?: string[];
}

interface CronPreset {
  name: string;
  expression: string;
  description: string;
  category: string;
}

interface SchedulerSettingsProps {
  isDarkMode: boolean;
}

// Debounce utility function
function debounce<T extends (...args: any[]) => any>(func: T, wait: number) {
  let timeout: NodeJS.Timeout | null = null;
  return (...args: Parameters<T>) => {
    if (timeout) {
      clearTimeout(timeout);
    }
    timeout = setTimeout(() => func(...args), wait);
  };
}

export function SchedulerSettings({ isDarkMode }: SchedulerSettingsProps) {
  const [jobs, setJobs] = useState<ScheduledJob[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>("");
  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);
  const [editingJob, setEditingJob] = useState<ScheduledJob | null>(null);
  const [presets, setPresets] = useState<CronPreset[]>([]);
  const [_isSubmitting, setIsSubmitting] = useState(false);
  const [_actionLoadingStates, setActionLoadingStates] = useState<Record<string, boolean>>({});

  // Form state with proper typing
  const [formData, setFormData] = useState<FormData>({
    name: "",
    description: "",
    task: "",
    cronExpression: "",
    selectedPreset: "",
  });
  const [cronValidation, setCronValidation] = useState<CronValidationResult | null>(null);
  const [_cronValidationLoading, setCronValidationLoading] = useState(false);

  // Helper functions defined early to avoid hoisting issues
  const resetForm = useCallback(() => {
    setFormData({
      name: "",
      description: "",
      task: "",
      cronExpression: "",
      selectedPreset: "",
    });
    setCronValidation(null);
  }, []);

  const sendMessage = useCallback(
    async (message: Record<string, unknown>): Promise<SendMessageResponse> => {
      return new Promise((resolve) => {
        chrome.runtime.sendMessage(message, resolve);
      });
    },
    [],
  );

  const setActionLoadingState = useCallback((jobId: string, loading: boolean) => {
    setActionLoadingStates((prev) => ({
      ...prev,
      [jobId]: loading,
    }));
  }, []);

  const validateForm = useCallback((): boolean => {
    const errors: string[] = [];

    if (!formData.name.trim()) {
      errors.push("Job name is required");
    }

    if (!formData.task.trim()) {
      errors.push("Task/prompt is required");
    }

    if (!formData.cronExpression.trim()) {
      errors.push("Cron expression is required");
    }

    if (cronValidation && !cronValidation.isValid) {
      errors.push("Please fix the cron expression");
    }

    if (errors.length > 0) {
      setError(errors.join(", "));
      return false;
    }

    setError("");
    return true;
  }, [formData, cronValidation]);

  const generateRequestId = () => {
    return `req_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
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

  useEffect(() => {
    loadJobs();
    loadPresets();
  }, []);

  const loadJobs = async () => {
    try {
      const response = await sendMessage({
        type: "SCHEDULER_GET_ALL_JOBS",
        requestId: generateRequestId(),
      });

      if (response.success && response.jobs) {
        setJobs(response.jobs);
      } else {
        setError(response.error || "Failed to load jobs");
      }
    } catch (err) {
      setError("Failed to communicate with background script");
      console.error("Load jobs error:", err);
    } finally {
      setLoading(false);
    }
  };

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

  // Debounced cron validation to reduce API calls
  const debouncedValidateCron = useCallback(
    debounce(async (expression: string) => {
      if (!expression.trim()) {
        setCronValidation(null);
        setCronValidationLoading(false);
        return;
      }

      try {
        setCronValidationLoading(true);
        const response: SendMessageResponse = await sendMessage({
          type: "SCHEDULER_VALIDATE_CRON",
          expression,
          requestId: generateRequestId(),
        });

        if (response.success) {
          setCronValidation({
            isValid: response.isValid || false,
            humanReadable: response.humanReadable,
            warnings: response.warnings,
            suggestions: response.suggestions,
          });
        }
      } catch (err) {
        console.error("Validate cron error:", err);
        setCronValidation({
          isValid: false,
          humanReadable: "Validation failed",
        });
      } finally {
        setCronValidationLoading(false);
      }
    }, 500),
    [],
  );

  const validateCron = useCallback(
    (expression: string) => {
      setCronValidationLoading(true);
      debouncedValidateCron(expression);
    },
    [debouncedValidateCron],
  );

  const handleCreateJob = useCallback(async () => {
    if (!validateForm()) {
      return;
    }

    setIsSubmitting(true);
    try {
      const response: SendMessageResponse = await sendMessage({
        type: "SCHEDULER_CREATE_JOB",
        options: {
          name: formData.name.trim(),
          description: formData.description.trim(),
          task: formData.task.trim(),
          cronExpression: formData.cronExpression.trim(),
        },
        requestId: generateRequestId(),
      });

      if (response.success) {
        await loadJobs();
        setIsCreateDialogOpen(false);
        resetForm();
        toast.success("Job created successfully", {
          description: `"${formData.name}" has been scheduled.`,
        });
      } else {
        setError(response.error || "Failed to create job");
        toast.error("Failed to create job", {
          description: response.error || "Unknown error occurred",
        });
      }
    } catch (err) {
      const errorMessage = "Failed to create job";
      setError(errorMessage);
      console.error("Create job error:", err);
      toast.error("Error", {
        description: errorMessage,
      });
    } finally {
      setIsSubmitting(false);
    }
  }, [formData, loadJobs, resetForm]);

  const handleUpdateJob = async () => {
    if (!editingJob) {
      return;
    }

    try {
      const response = await sendMessage({
        type: "SCHEDULER_UPDATE_JOB",
        jobId: editingJob.id,
        updates: {
          name: formData.name,
          description: formData.description,
          task: formData.task,
          cronExpression: formData.cronExpression,
        },
        requestId: generateRequestId(),
      });

      if (response.success) {
        await loadJobs();
        setEditingJob(null);
        resetForm();
      } else {
        setError(response.error || "Failed to update job");
      }
    } catch (err) {
      setError("Failed to update job");
      console.error("Update job error:", err);
    }
  };

  const handleDeleteJob = async (jobId: string) => {
    if (!confirm("Are you sure you want to delete this job?")) {
      return;
    }

    try {
      const response = await sendMessage({
        type: "SCHEDULER_DELETE_JOB",
        jobId,
        requestId: generateRequestId(),
      });

      if (response.success) {
        await loadJobs();
      } else {
        setError(response.error || "Failed to delete job");
      }
    } catch (err) {
      setError("Failed to delete job");
      console.error("Delete job error:", err);
    }
  };

  const handleToggleJob = async (job: ScheduledJob) => {
    try {
      const response = await sendMessage({
        type: "SCHEDULER_UPDATE_JOB",
        jobId: job.id,
        updates: { isActive: !job.isActive },
        requestId: generateRequestId(),
      });

      if (response.success) {
        await loadJobs();
      } else {
        setError(response.error || "Failed to toggle job");
      }
    } catch (err) {
      setError("Failed to toggle job");
      console.error("Toggle job error:", err);
    }
  };

  const handleTriggerJob = useCallback(async (jobId: string) => {
    setActionLoadingState(jobId, true);
    try {
      const response: SendMessageResponse = await sendMessage({
        type: "SCHEDULER_TRIGGER_JOB",
        jobId,
        requestId: generateRequestId(),
      });

      if (response.success) {
        toast.success("Job triggered", {
          description: "The job is now running in the background.",
        });
      } else {
        setError(response.error || "Failed to trigger job");
        toast.error("Failed to trigger job", {
          description: response.error || "Unknown error occurred",
        });
      }
    } catch (err) {
      const errorMessage = "Failed to trigger job";
      setError(errorMessage);
      console.error("Trigger job error:", err);
      toast.error("Error", {
        description: errorMessage,
      });
    } finally {
      setActionLoadingState(jobId, false);
    }
  }, []);

  const openEditDialog = (job: ScheduledJob) => {
    setEditingJob(job);
    setFormData({
      name: job.name,
      description: job.description || "",
      task: job.task,
      cronExpression: job.cronExpression,
      selectedPreset: "",
    });
    validateCron(job.cronExpression);
  };

  const formatDate = (timestamp?: number) => {
    if (!timestamp) {
      return "Never";
    }
    return new Date(timestamp).toLocaleString();
  };

  if (loading) {
    return (
      <div className="p-6">
        <div className="text-center">Loading scheduler...</div>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-left">Scheduled Jobs</h2>
          <p className="text-muted-foreground">
            Create and manage automated agent tasks with cron expressions.
          </p>
        </div>
        <Dialog open={isCreateDialogOpen} onOpenChange={setIsCreateDialogOpen}>
          <DialogTrigger asChild>
            <Button onClick={() => resetForm()}>
              <Plus className="w-4 h-4 mr-2" />
              Create Job
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-2xl">
            <DialogHeader>
              <DialogTitle>Create Scheduled Job</DialogTitle>
            </DialogHeader>
            <JobForm
              formData={formData}
              setFormData={setFormData}
              cronValidation={cronValidation}
              presets={presets}
              onPresetSelect={handlePresetSelect}
              onCronChange={(expression) => {
                setFormData((prev) => ({ ...prev, cronExpression: expression }));
                validateCron(expression);
              }}
              onSubmit={handleCreateJob}
              onCancel={() => setIsCreateDialogOpen(false)}
              submitLabel="Create Job"
            />
          </DialogContent>
        </Dialog>
      </div>

      {error && (
        <Alert>
          <AlertTriangle className="h-4 w-4" />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <div className="border rounded-lg">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Schedule</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Last Run</TableHead>
              <TableHead>Next Run</TableHead>
              <TableHead>Runs</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {jobs.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className="text-center py-8 text-muted-foreground">
                  No scheduled jobs found. Create your first job to get started.
                </TableCell>
              </TableRow>
            ) : (
              jobs.map((job) => (
                <TableRow key={job.id}>
                  <TableCell>
                    <div>
                      <div className="font-medium">{job.name}</div>
                      {job.description && (
                        <div className="text-sm text-muted-foreground">{job.description}</div>
                      )}
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center space-x-2">
                      <Clock className="w-4 h-4" />
                      <code className="text-sm bg-muted px-2 py-1 rounded">
                        {job.cronExpression}
                      </code>
                    </div>
                  </TableCell>
                  <TableCell>
                    <Badge variant={job.isActive ? "default" : "secondary"}>
                      {job.isActive ? "Active" : "Inactive"}
                    </Badge>
                    {job.sourceType === "chat" && (
                      <Badge variant="outline" className="ml-2">
                        From Chat
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell>{formatDate(job.lastRunAt)}</TableCell>
                  <TableCell>{formatDate(job.nextRunAt)}</TableCell>
                  <TableCell>{job.runCount}</TableCell>
                  <TableCell className="text-right">
                    <div className="flex items-center justify-end space-x-2">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleToggleJob(job)}
                        title={job.isActive ? "Disable job" : "Enable job"}
                      >
                        {job.isActive ? (
                          <ToggleRight className="w-4 h-4" />
                        ) : (
                          <ToggleLeft className="w-4 h-4" />
                        )}
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleTriggerJob(job.id)}
                        title="Run now"
                      >
                        <Play className="w-4 h-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => openEditDialog(job)}
                        title="Edit job"
                      >
                        <Edit2 className="w-4 h-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleDeleteJob(job.id)}
                        className="text-destructive hover:text-destructive"
                        title="Delete job"
                      >
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      {editingJob && (
        <Dialog open={true} onOpenChange={() => setEditingJob(null)}>
          <DialogContent className="max-w-2xl">
            <DialogHeader>
              <DialogTitle>Edit Job: {editingJob.name}</DialogTitle>
            </DialogHeader>
            <JobForm
              formData={formData}
              setFormData={setFormData}
              cronValidation={cronValidation}
              presets={presets}
              onPresetSelect={handlePresetSelect}
              onCronChange={(expression) => {
                setFormData((prev) => ({ ...prev, cronExpression: expression }));
                validateCron(expression);
              }}
              onSubmit={handleUpdateJob}
              onCancel={() => setEditingJob(null)}
              submitLabel="Update Job"
            />
          </DialogContent>
        </Dialog>
      )}
      <Toaster />
    </div>
  );
}

// Add display name for better debugging
SchedulerSettings.displayName = "SchedulerSettings";

interface JobFormProps {
  formData: any;
  setFormData: (data: any) => void;
  cronValidation: any;
  presets: CronPreset[];
  onPresetSelect: (preset: string) => void;
  onCronChange: (expression: string) => void;
  onSubmit: () => void;
  onCancel: () => void;
  submitLabel: string;
}

function JobForm({
  formData,
  setFormData,
  cronValidation,
  presets,
  onPresetSelect,
  onCronChange,
  onSubmit,
  onCancel,
  submitLabel,
}: JobFormProps) {
  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="name">Job Name *</Label>
        <Input
          id="name"
          value={formData.name}
          onChange={(e) => setFormData((prev: any) => ({ ...prev, name: e.target.value }))}
          placeholder="My Scheduled Task"
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="description">Description</Label>
        <Input
          id="description"
          value={formData.description}
          onChange={(e) => setFormData((prev: any) => ({ ...prev, description: e.target.value }))}
          placeholder="What does this job do?"
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="task">Task/Prompt *</Label>
        <Textarea
          id="task"
          value={formData.task}
          onChange={(e) => setFormData((prev: any) => ({ ...prev, task: e.target.value }))}
          placeholder="Describe what the agent should do..."
          rows={3}
        />
      </div>

      <div className="space-y-2">
        <Label>Schedule</Label>
        <div className="space-y-2">
          <Select value={formData.selectedPreset} onValueChange={onPresetSelect}>
            <SelectTrigger>
              <SelectValue placeholder="Choose a preset or enter custom cron expression" />
            </SelectTrigger>
            <SelectContent>
              {presets.map((preset) => (
                <SelectItem key={preset.name} value={preset.name}>
                  {preset.name} - {preset.description}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <div className="space-y-2">
            <Label htmlFor="cron">Cron Expression *</Label>
            <Input
              id="cron"
              value={formData.cronExpression}
              onChange={(e) => onCronChange(e.target.value)}
              placeholder="0 9 * * 1 (Every Monday at 9 AM)"
              className={cronValidation && !cronValidation.isValid ? "border-destructive" : ""}
            />
            {cronValidation && (
              <div className="text-sm">
                {cronValidation.isValid ? (
                  <div className="text-green-600">✓ {cronValidation.humanReadable}</div>
                ) : (
                  <div className="text-destructive">✗ Invalid cron expression</div>
                )}
                {cronValidation.warnings && cronValidation.warnings.length > 0 && (
                  <div className="text-yellow-600 mt-1">⚠ {cronValidation.warnings.join(", ")}</div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="flex justify-end space-x-2">
        <Button variant="outline" onClick={onCancel}>
          Cancel
        </Button>
        <Button
          onClick={onSubmit}
          disabled={!cronValidation?.isValid || !formData.name.trim() || !formData.task.trim()}
        >
          {submitLabel}
        </Button>
      </div>
    </div>
  );
}
