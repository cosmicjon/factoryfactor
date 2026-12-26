import type { Employee } from './types';
import { SHIFT_HOURS } from './content';

export const weekdayIndex = (hour: number) => Math.floor(hour / 24) % 7;
export const dayOff = (e: Employee, hour: number) =>
  e.retention?.absent === Math.floor(hour / 24) + 1 || (e.daysOff?.includes(weekdayIndex(hour)) ?? false);
export const lunchHours = (e: Employee) => e.breakHours ?? 1;
export const atLunch = (e: Employee, hour: number) =>
  !dayOff(e, hour) && hour % 24 >= 12 && hour % 24 < 12 + lunchHours(e);
export const scheduled = (e: Employee, hour: number) =>
  !dayOff(e, hour) && !atLunch(e, hour);
export const regularHours = (e: Employee, hour: number) =>
  dayOff(e, hour) ? 0 : SHIFT_HOURS - lunchHours(e);
