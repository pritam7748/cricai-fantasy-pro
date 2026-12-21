import { Lang } from '../types/fantasy';

export function formatMatchDateTime(iso: string | undefined | null, lang: Lang) {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;

  const locale = lang === 'bn' ? 'bn-IN' : 'en-IN';
  const dateLabel = new Intl.DateTimeFormat(locale, {
    timeZone: 'Asia/Kolkata',
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date);

  const timeLabel = new Intl.DateTimeFormat(locale, {
    timeZone: 'Asia/Kolkata',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(date);

  const diffMs = date.getTime() - Date.now();
  let countdown = '';
  let isSoon = false;
  if (diffMs <= 0) {
    countdown = lang === 'bn' ? 'শুরু হয়েছে / লাইভ' : 'Started / Live';
    isSoon = true;
  } else {
    const totalMins = Math.floor(diffMs / 60000);
    const days = Math.floor(totalMins / (60 * 24));
    const hours = Math.floor((totalMins % (60 * 24)) / 60);
    const mins = totalMins % 60;
    if (days > 0) {
      countdown = lang === 'bn' ? `${days} দিন ${hours} ঘণ্টা বাকি` : `Starts in ${days}d ${hours}h`;
    } else if (hours > 0) {
      countdown = lang === 'bn' ? `${hours} ঘণ্টা ${mins} মি. বাকি` : `Starts in ${hours}h ${mins}m`;
      isSoon = hours <= 1;
    } else {
      countdown = lang === 'bn' ? `${mins} মিনিট বাকি (টস টাইম!)` : `Starts in ${mins}m (Toss!)`;
      isSoon = true;
    }
  }

  return {
    dateLabel,
    timeLabel: `${timeLabel} IST`,
    countdown,
    isSoon,
  };
}
