import { CalendarEvent } from "@/types/task";
import { getGoogleAccessToken, refreshGoogleAccessToken } from "./auth";

export async function fetchCalendarEvents(
  timeMin: string,
  timeMax: string
): Promise<CalendarEvent[]> {
  let accessToken = getGoogleAccessToken();
  if (!accessToken) {
    accessToken = await refreshGoogleAccessToken();
    if (!accessToken) return [];
  }

  // Defaults to the signed-in user's primary calendar. Override with
  // NEXT_PUBLIC_GOOGLE_CALENDAR_ID to point at a shared calendar.
  const calendarId = process.env.NEXT_PUBLIC_GOOGLE_CALENDAR_ID || "primary";

  const params = new URLSearchParams({
    calendarId,
    timeMin,
    timeMax,
    singleEvents: "true",
    orderBy: "startTime",
    maxResults: "50",
  });

  const res = await fetch(
    `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events?${params}`,
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    }
  );

  if (!res.ok) {
    console.error("Calendar API error:", res.status);
    return [];
  }

  const data = await res.json();

  return (data.items || []).map((item: Record<string, unknown>) => ({
    id: item.id as string,
    title: (item.summary as string) || "(無題)",
    start: ((item.start as Record<string, string>)?.dateTime || (item.start as Record<string, string>)?.date) as string,
    end: ((item.end as Record<string, string>)?.dateTime || (item.end as Record<string, string>)?.date) as string,
    allDay: !!(item.start as Record<string, string>)?.date,
    color: (item.colorId as string) || undefined,
  }));
}
