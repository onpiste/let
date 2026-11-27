/**
 * Chrome Alarms API wrapper for scheduler
 * Manages Chrome alarms for scheduled job execution
 */

export interface AlarmInfo {
  name: string;
  scheduledTime: number;
  periodInMinutes?: number;
}

export class AlarmManager {
  private static readonly ALARM_PREFIX = "scheduler_job_";

  /**
   * Create a Chrome alarm for a job
   */
  static async createAlarm(jobId: string, when: number, periodInMinutes?: number): Promise<void> {
    const alarmName = AlarmManager.getAlarmName(jobId);

    const alarmInfo: chrome.alarms.AlarmCreateInfo = {
      when,
      periodInMinutes,
    };

    return new Promise((resolve, reject) => {
      chrome.alarms.create(alarmName, alarmInfo);
      // Chrome alarms API doesn't return a promise or call callback on success
      // We'll assume it succeeded unless we get an error
      setTimeout(() => {
        if (chrome.runtime.lastError) {
          reject(new Error(chrome.runtime.lastError.message));
        } else {
          resolve();
        }
      }, 100);
    });
  }

  /**
   * Get alarm information
   */
  static async getAlarm(jobId: string): Promise<chrome.alarms.Alarm | null> {
    const alarmName = AlarmManager.getAlarmName(jobId);

    return new Promise((resolve) => {
      chrome.alarms.get(alarmName, (alarm) => {
        resolve(alarm || null);
      });
    });
  }

  /**
   * Clear/delete an alarm
   */
  static async clearAlarm(jobId: string): Promise<boolean> {
    const alarmName = AlarmManager.getAlarmName(jobId);

    return new Promise((resolve) => {
      chrome.alarms.clear(alarmName, (wasCleared) => {
        resolve(wasCleared || false);
      });
    });
  }

  /**
   * Get all scheduler-related alarms
   */
  static async getAllSchedulerAlarms(): Promise<chrome.alarms.Alarm[]> {
    return new Promise((resolve) => {
      chrome.alarms.getAll((alarms) => {
        const schedulerAlarms = alarms.filter((alarm) =>
          alarm.name.startsWith(AlarmManager.ALARM_PREFIX),
        );
        resolve(schedulerAlarms);
      });
    });
  }

  /**
   * Clear all scheduler alarms
   */
  static async clearAllSchedulerAlarms(): Promise<void> {
    const alarms = await AlarmManager.getAllSchedulerAlarms();
    const clearPromises = alarms.map((alarm) => {
      return new Promise<void>((resolve) => {
        chrome.alarms.clear(alarm.name, () => resolve());
      });
    });
    await Promise.all(clearPromises);
  }

  /**
   * Listen for alarm events
   */
  static onAlarm(callback: (alarm: chrome.alarms.Alarm) => void): void {
    chrome.alarms.onAlarm.addListener((alarm) => {
      if (alarm.name.startsWith(AlarmManager.ALARM_PREFIX)) {
        callback(alarm);
      }
    });
  }

  /**
   * Remove alarm listener
   */
  static offAlarm(callback: (alarm: chrome.alarms.Alarm) => void): void {
    chrome.alarms.onAlarm.removeListener(callback);
  }

  /**
   * Extract job ID from alarm name
   */
  static getJobIdFromAlarmName(alarmName: string): string | null {
    if (!alarmName.startsWith(AlarmManager.ALARM_PREFIX)) {
      return null;
    }
    return alarmName.substring(AlarmManager.ALARM_PREFIX.length);
  }

  /**
   * Generate alarm name for a job
   */
  private static getAlarmName(jobId: string): string {
    return `${AlarmManager.ALARM_PREFIX}${jobId}`;
  }

  /**
   * Update an existing alarm
   */
  static async updateAlarm(jobId: string, when: number, periodInMinutes?: number): Promise<void> {
    // Clear the old alarm first
    await AlarmManager.clearAlarm(jobId);
    // Create a new alarm
    await AlarmManager.createAlarm(jobId, when, periodInMinutes);
  }

  /**
   * Check if an alarm exists for a job
   */
  static async hasAlarm(jobId: string): Promise<boolean> {
    const alarm = await AlarmManager.getAlarm(jobId);
    return alarm !== null;
  }

  /**
   * Get the next scheduled time for a job's alarm
   */
  static async getNextScheduledTime(jobId: string): Promise<number | null> {
    const alarm = await AlarmManager.getAlarm(jobId);
    return alarm?.scheduledTime || null;
  }

  /**
   * Get alarm statistics
   */
  static async getAlarmStats(): Promise<{
    totalAlarms: number;
    nextAlarm: chrome.alarms.Alarm | null;
    averageInterval: number;
  }> {
    const alarms = await AlarmManager.getAllSchedulerAlarms();

    if (alarms.length === 0) {
      return {
        totalAlarms: 0,
        nextAlarm: null,
        averageInterval: 0,
      };
    }

    // Find next alarm (soonest scheduled time)
    const nextAlarm = alarms.reduce((earliest, current) =>
      current.scheduledTime < earliest.scheduledTime ? current : earliest,
    );

    // Calculate average interval for periodic alarms
    const periodicAlarms = alarms.filter((alarm) => alarm.periodInMinutes);
    const averageInterval =
      periodicAlarms.length > 0
        ? periodicAlarms.reduce((sum, alarm) => sum + (alarm.periodInMinutes || 0), 0) /
          periodicAlarms.length
        : 0;

    return {
      totalAlarms: alarms.length,
      nextAlarm,
      averageInterval,
    };
  }
}
