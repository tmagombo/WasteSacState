//over and under serviced bins using CSUN's methods
//40% or less = over serviced (service less often)
//75% or more = under serviced (service more often), from the README's "frequently at 75% or 100%"

//only pickups from the last 8 weeks count (about half a semester), so readings
//from older schedules or another season (summer, move-in) drop out on their own
const MIN_PICKUPS_TO_JUDGE = 3;
const OVER_SERVICED_MAX = 40;
const UNDER_SERVICED_MIN = 75;
const SERVICE_WINDOW_WEEKS = 8;

function getMedian(values) {
    const sorted = [...values].sort((a,b) => a -b);
    const middle = Math.floor(sorted.length / 2);
    if (sorted.length % 2 === 1) {
        return sorted[middle]
    }
    return (sorted[middle - 1] + sorted[middle]) / 2;
}

function  getServiceStatus(fullnessReadings) {
    if (fullnessReadings.length < MIN_PICKUPS_TO_JUDGE) {
        return null;
    }
    const median = getMedian(fullnessReadings);
    if (median <= OVER_SERVICED_MAX) return "over";
    if (median >= UNDER_SERVICED_MIN) return "under";
    return null;
}

function getSuggestedPickups(status, currentPickups) {
    if (currentPickups === null) {
        return null;
    }

    if (status === "over") {
        return Math.max(1, currentPickups - 1);
    }
    return currentPickups + 1;
}

