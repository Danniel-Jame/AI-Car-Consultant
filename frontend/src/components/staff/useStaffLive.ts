/**
 * Live refresh for staff pages: the notification stream (StaffLayout) announces
 * every pushed lead change — new lead, claim, assignment, status, test drive —
 * and each page re-fetches its own data. Bursts collapse into one refresh.
 */
import { useEffect, useRef } from 'react';

const STAFF_LIVE_EVENT = 'p088:staff-live';

export function announceStaffChange(): void {
  window.dispatchEvent(new Event(STAFF_LIVE_EVENT));
}

export function useStaffLive(refresh: () => void): void {
  const latest = useRef(refresh);
  useEffect(() => {
    latest.current = refresh;
  }, [refresh]);
  useEffect(() => {
    let timer: number | undefined;
    const onChange = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => latest.current(), 250);
    };
    window.addEventListener(STAFF_LIVE_EVENT, onChange);
    return () => {
      window.removeEventListener(STAFF_LIVE_EVENT, onChange);
      window.clearTimeout(timer);
    };
  }, []);
}
