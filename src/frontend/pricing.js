// Pricing calculations to showcase on the dashboard
// Prices per pickup come from the Atlas contract (MA200229, Exhibit C) and include disposal:
//   $16 per dumpster or trash trailer (Tables 2A, 3 and 7)
//   $15 per residence-hall recycling dumpster (Table 9)
//   $29 per Facilities Management green-waste trailer (Table 4)
// Gallon carts have no contract price. Roll-offs (10 yds+) cost $130 a haul plus a fee
// per ton, and we don't have weights, so both are left out of the estimates for now.

const PRICE_PER_DUMPSTER_PICKUP = 16;
const PRICE_PER_HOUSING_RECYCLING_PICKUP = 15;
const PRICE_PER_GREEN_WASTE_TRAILER_PICKUP = 29;
const DUMPSTER_MAX_YARDS = 8;
const WEEKS_PER_MONTH = 4.33;

// Inventory building names that are residence halls (contract Tables 6 and 8)
const RESIDENCE_HALLS = ["AMC", "DESMOND", "DRAPER", "JENKINS", "RIVERVIEW", "SIERRA", "SUTTER"];

// "4YD" = 4, "64GAL" = null (carts aren't measured in yards)
function getYards(containerSize) {
    const size = String(containerSize ?? "").trim().toUpperCase();
    if (!size.endsWith("YD")) {
        return null;
    }
    const yards = parseFloat(size);
    return Number.isFinite(yards) ? yards : null;
}

function isRollOff(bin) {
    const yards = getYards(bin.container);
    return yards !== null && yards > DUMPSTER_MAX_YARDS;
}

// Contract price to empty this bin once, or null for carts and roll-offs
function getPricePerPickup(bin) {
    const yards = getYards(bin.container);
    if (yards === null || yards > DUMPSTER_MAX_YARDS) {
        return null;
    }

    const building = bin.building.toUpperCase();
    if (building.startsWith("FM TRAILERS") && bin.wasteStream === "Organics") {
        return PRICE_PER_GREEN_WASTE_TRAILER_PICKUP;
    }
    if (bin.wasteStream === "Recycling" && RESIDENCE_HALLS.some(hall => building.includes(hall))) {
        return PRICE_PER_HOUSING_RECYCLING_PICKUP;
    }
    return PRICE_PER_DUMPSTER_PICKUP;
}

// Short reason a bin has no cost figure, for table cells
function getNoPriceReason(bin) {
    if (isRollOff(bin)) return "Priced by weight";
    if (getPricePerPickup(bin) === null) return "No contract price";
    return "No pickup frequency";
}

// "2" = 2, "1 (25)" = 1, "" (a blank cell) = null
function getPickupsPerWeek(value) {
    const pickups = parseFloat(value);
    return Number.isFinite(pickups) && pickups > 0 ? pickups:null;
}

//estimated monthly cost
function getMonthlyCost(bin) {
    const price = getPricePerPickup(bin);
    if (price === null || bin.pickupsPerWeek === null) {
        return null;
    }
    return price * bin.pickupsPerWeek * WEEKS_PER_MONTH;
}

function formatMoney(amount) {
    return amount.toLocaleString(
        "en-US",
        {style: "currency", currency: "USD", minimumFractionDigits: 0, maximumFractionDigits: 0}
    );
}

function getMonthlyChange(bin, newPickupsPerWeek) {
    const price = getPricePerPickup(bin);
    if (price === null || bin.pickupsPerWeek === null || newPickupsPerWeek === null) {
        return null;
    }
    return price * (newPickupsPerWeek - bin.pickupsPerWeek) * WEEKS_PER_MONTH;
}