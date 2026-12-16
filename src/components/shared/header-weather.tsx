import { format } from "date-fns";
import { useWeather } from "@/api";
import { parseLocalDate } from "@/lib/time-utils";
import { weatherIcon } from "@/lib/weather-icons";
import { useAppStore } from "@/stores";

/** A smaller chance of rain is not worth the bar's room. */
const WORTH_SAYING_PERCENT = 20;

/**
 * The forecast in one short strip of the header bar: now, today's high and low,
 * then the coming days. Tapping it opens the Weather screen. It takes whatever
 * room the bar has left: the days sit in a wrapping row one line tall, so a day
 * that does not fit drops out of sight instead of crowding what is beside it.
 * Nothing at all until the family sets a location.
 */
export function HeaderWeather() {
  const weather = useWeather().data?.data;
  const setActiveModule = useAppStore((state) => state.setActiveModule);
  if (!weather) return null;

  const { current } = weather;
  const [today, ...comingDays] = weather.daily;
  const Icon = weatherIcon(current.weatherCode, current.isDay);

  return (
    <button
      type="button"
      onClick={() => setActiveModule("weather")}
      aria-label={`${current.temperature}°, ${current.description}. Open the weather`}
      className="flex h-11 min-w-0 flex-1 items-center gap-3 overflow-hidden rounded-lg px-1 text-left transition-colors hover:bg-muted"
    >
      <span className="flex shrink-0 items-center gap-2">
        <Icon className="h-6 w-6 text-foreground" aria-hidden="true" />
        <span className="text-xl font-semibold leading-none text-foreground">
          {current.temperature}°
        </span>
        <span className="flex flex-col whitespace-nowrap text-xs leading-4">
          <span className="font-medium text-foreground">
            {current.description}
          </span>
          {today && (
            <span className="text-muted-foreground">
              {today.high}° / {today.low}°
            </span>
          )}
        </span>
      </span>

      <span className="flex h-8 min-w-0 flex-1 flex-wrap gap-x-2 overflow-hidden">
        {comingDays.map((day) => {
          const DayIcon = weatherIcon(day.weatherCode, true);
          const chance = day.precipitationChance ?? 0;
          return (
            <span
              key={day.date}
              data-testid="header-weather-day"
              className="flex h-8 flex-col whitespace-nowrap text-xs leading-4"
            >
              <span className="flex items-center gap-1 font-medium text-foreground">
                {format(parseLocalDate(day.date), "EEE")}
                <DayIcon className="h-3.5 w-3.5" aria-hidden="true" />
                {chance >= WORTH_SAYING_PERCENT && (
                  <span className="font-normal text-muted-foreground">
                    {chance}%
                  </span>
                )}
              </span>
              <span className="text-muted-foreground">
                {day.high}°/{day.low}°
              </span>
            </span>
          );
        })}
      </span>
    </button>
  );
}
