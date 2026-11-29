"use client";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle
} from "@/components/ui/card";
import { motion } from "framer-motion";
import CalendarHeatmap from "react-calendar-heatmap";

import "react-calendar-heatmap/dist/styles.css";

interface ActivityData {
  date: string; // YYYY-MM-DD
  count: number;
}

interface ActivityHeatmapProps {
  data: ActivityData[];
  onDayClick?: (date: string, count: number) => void;
}

export function ActivityHeatmap({ data, onDayClick }: ActivityHeatmapProps) {
  // Calculate date range (last year)
  const endDate = new Date();
  const startDate = new Date();
  startDate.setFullYear(endDate.getFullYear() - 1);

  // Calculate total tasks
  const totalTasks = data.reduce((sum, item) => sum + item.count, 0);

  // Find most active day
  const mostActiveDay = data.reduce(
    (max, item) => (item.count > max.count ? item : max),
    {
      date: "",
      count: 0
    }
  );

  const formatMostActiveDay = (dateStr: string) => {
    if (!dateStr) {
      return "N/A";
    }
    const date = new Date(dateStr);
    return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  };

  // Transform data for the heatmap
  const heatmapData = data.map((item) => ({
    date: item.date,
    count: item.count
  }));

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, delay: 0.2 }}
    >
      <Card>
        <CardHeader>
          <CardTitle>Activity Overview</CardTitle>
          <CardDescription>
            {totalTasks} tasks in the last year
            {mostActiveDay.count > 0 &&
              ` • Most active: ${formatMostActiveDay(mostActiveDay.date)}`}
          </CardDescription>
        </CardHeader>
        <CardContent className="pb-0">
          <div className="activity-heatmap overflow-x-auto">
            <CalendarHeatmap
              startDate={startDate}
              endDate={endDate}
              values={heatmapData}
              classForValue={(value: any) => {
                if (!value) {
                  return "color-empty";
                }
                if (value.count === 0) {
                  return "color-empty";
                }
                if (value.count <= 2) {
                  return "color-scale-1";
                }
                if (value.count <= 5) {
                  return "color-scale-2";
                }
                if (value.count <= 10) {
                  return "color-scale-3";
                }
                return "color-scale-4";
              }}
              onClick={(value: any) => {
                if (value && onDayClick) {
                  onDayClick(value.date, value.count);
                }
              }}
              showWeekdayLabels={true}
              showMonthLabels={true}
            />
          </div>
        </CardContent>
      </Card>

      <style jsx global>{`
        .activity-heatmap .react-calendar-heatmap {
          width: 100%;
          min-width: 600px;
        }

        .activity-heatmap .react-calendar-heatmap .color-empty {
          fill: #ebedf0;
        }

        .activity-heatmap .react-calendar-heatmap .color-scale-1 {
          fill: #c6e48b;
        }

        .activity-heatmap .react-calendar-heatmap .color-scale-2 {
          fill: #7bc96f;
        }

        .activity-heatmap .react-calendar-heatmap .color-scale-3 {
          fill: #239a3b;
        }

        .activity-heatmap .react-calendar-heatmap .color-scale-4 {
          fill: #196127;
        }

        .activity-heatmap .react-calendar-heatmap .color-empty:hover,
        .activity-heatmap .react-calendar-heatmap .color-scale-1:hover,
        .activity-heatmap .react-calendar-heatmap .color-scale-2:hover,
        .activity-heatmap .react-calendar-heatmap .color-scale-3:hover,
        .activity-heatmap .react-calendar-heatmap .color-scale-4:hover {
          stroke: #000;
          stroke-width: 1px;
        }

        .activity-heatmap .react-calendar-heatmap text {
          font-size: 10px;
          fill: #586069;
        }

        .activity-heatmap
          .react-calendar-heatmap
          .react-calendar-heatmap-month-label {
          font-size: 11px;
        }

        .activity-heatmap
          .react-calendar-heatmap
          .react-calendar-heatmap-weekday-label {
          font-size: 9px;
        }

        .dark .activity-heatmap .react-calendar-heatmap .color-empty {
          fill: #161b22;
        }

        .dark .activity-heatmap .react-calendar-heatmap .color-scale-1 {
          fill: #0e4429;
        }

        .dark .activity-heatmap .react-calendar-heatmap .color-scale-2 {
          fill: #006d32;
        }

        .dark .activity-heatmap .react-calendar-heatmap .color-scale-3 {
          fill: #26a641;
        }

        .dark .activity-heatmap .react-calendar-heatmap .color-scale-4 {
          fill: #39d353;
        }

        .dark .activity-heatmap .react-calendar-heatmap .color-empty:hover,
        .dark .activity-heatmap .react-calendar-heatmap .color-scale-1:hover,
        .dark .activity-heatmap .react-calendar-heatmap .color-scale-2:hover,
        .dark .activity-heatmap .react-calendar-heatmap .color-scale-3:hover,
        .dark .activity-heatmap .react-calendar-heatmap .color-scale-4:hover {
          stroke: #f8fafc;
        }

        .dark .activity-heatmap .react-calendar-heatmap text {
          fill: #8b949e;
        }
      `}</style>
    </motion.div>
  );
}
