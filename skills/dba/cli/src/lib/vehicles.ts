// DBA's vehicle section (/mobility): one search key per vehicle type, as its search pages name them
// (/mobility/search/car → SEARCH_ID_CAR_USED). `category list` shows them as top-level categories with ids
// "mobility:<type>", which cannot clash with the marketplace's dotted ids, and `listing search` sends such an id to
// its own search key.

/** The seller filter: its parameter and the values for private and business sellers differ by vehicle type. */
type Seller = { param: "dealer_segment" | "caravan_dealer_segment"; private: string; business: string };

export type Vehicle = {
  id: string;
  name: string;
  searchKey: string;
  seller: Seller;
  /** The make filter: "variant" for cars (make, then model), "make" elsewhere. */
  makeParam: "make" | "variant";
  /**
   * Types whose ads say where the vehicle is (Danmark or Udlandet) and that have ads abroad: only those in Denmark
   * are asked for. Boats: some 100 of a Danish broker's boats lie abroad.
   */
  inDenmark?: { param: "motor_ad_location"; value: string };
  /** A type that is part of another's search, narrowed by its registration class: vans are cars registered as Varebil. */
  registrationClass?: string[];
};

const CAR: Seller = { param: "dealer_segment", private: "3", business: "2" };
const MOTOR: Seller = { param: "dealer_segment", private: "1", business: "0" };
const CARAVAN: Seller = { param: "caravan_dealer_segment", private: "3", business: "2" };

export const VEHICLES: Vehicle[] = [
  { id: "mobility:car", name: "Biler", searchKey: "SEARCH_ID_CAR_USED", seller: CAR, makeParam: "variant" },
  // The car search's Kategori: 2 Varebil inkl. moms, 8 Varebil ex. moms (1 is Personbil).
  { id: "mobility:van", name: "Varebiler", searchKey: "SEARCH_ID_CAR_USED", seller: CAR, makeParam: "variant", registrationClass: ["2", "8"] },
  { id: "mobility:mc", name: "Motorcykler", searchKey: "SEARCH_ID_MC_USED", seller: MOTOR, makeParam: "make" },
  { id: "mobility:scooter", name: "Scootere og knallerter", searchKey: "SEARCH_ID_MC_SCOOTER", seller: MOTOR, makeParam: "make" },
  { id: "mobility:atv", name: "ATV", searchKey: "SEARCH_ID_MC_ATV", seller: MOTOR, makeParam: "make" },
  { id: "mobility:boat", name: "Både", searchKey: "SEARCH_ID_BOAT_USED", seller: MOTOR, makeParam: "make", inDenmark: { param: "motor_ad_location", value: "1" } },
  { id: "mobility:caravan", name: "Campingvogne", searchKey: "SEARCH_ID_CAR_CARAVAN", seller: CARAVAN, makeParam: "make" },
  { id: "mobility:motorhome", name: "Autocampere", searchKey: "SEARCH_ID_CAR_MOBILE_HOME", seller: CARAVAN, makeParam: "make", inDenmark: { param: "motor_ad_location", value: "1" } },
  { id: "mobility:truck", name: "Lastbiler og anhængere", searchKey: "SEARCH_ID_CAR_TRUCK", seller: CAR, makeParam: "make" },
  { id: "mobility:bus", name: "Busser og minibusser", searchKey: "SEARCH_ID_CAR_BUS", seller: CAR, makeParam: "make" },
  { id: "mobility:construction", name: "Bygge- og anlægsmaskiner", searchKey: "SEARCH_ID_CAR_AGRI", seller: CAR, makeParam: "make" },
  { id: "mobility:tractor", name: "Traktorer", searchKey: "SEARCH_ID_AGRICULTURE_TRACTOR", seller: MOTOR, makeParam: "make" },
  { id: "mobility:combine", name: "Mejetærskere", searchKey: "SEARCH_ID_AGRICULTURE_THRESHING", seller: MOTOR, makeParam: "make" },
  { id: "mobility:farm-machinery", name: "Landbrugsmaskiner og materiel", searchKey: "SEARCH_ID_AGRICULTURE_TOOL", seller: MOTOR, makeParam: "make" },
];

/**
 * DBA's twelve regions, Færøerne (0.200011) and Grønland (0.200012) among them. A search that names no region asks
 * for all twelve, so a listing DBA places in no Danish region (a few dealers' machines, about ten boats, with no
 * location at all) never comes out.
 */
export const DANISH_REGIONS = Array.from({ length: 12 }, (_, i) => `0.2000${String(i + 1).padStart(2, "0")}`);
