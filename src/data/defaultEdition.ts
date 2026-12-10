import { NewsEdition } from "../types/news";

export const DEFAULT_EDITION: NewsEdition = {
  editionTitle: "The Meridian Morning Edition",
  editionSubtitle:
    "Municipal grid reforms, next-generation optical silicon foundries, and deep-ocean thermal mapping shape Thursday's global dispatch.",
  documentScope: "Vol. XIV · No. 284 · International Broadsheet",
  keyMetrics: [
    {
      label: "Municipal Microgrids",
      value: "+38.4%",
      context: "Peak load resilience across 14 port cities in 2026",
    },
    {
      label: "Optical Lithography Yield",
      value: "94.2%",
      context: "Pilot wafer throughput reported in European cleanrooms",
    },
    {
      label: "Atlantic Thermal Drift",
      value: "+0.41°C",
      context: "Abyssal baseline shift measured at 3,200m depth",
    },
    {
      label: "Sovereign Liquidity Buffer",
      value: "€1.42T",
      context: "Aggregate cross-border reserve coverage ratio",
    },
  ],
  leadStory: {
    id: "lead-civic-grids",
    kicker: "Civic Infrastructure",
    category: "World",
    title: "Coastal Cities Rewire Harbor Districts Around Shared Thermal Microgrids",
    deck: "From Copenhagen to Rotterdam, municipal authorities are pairing timber civic architecture with seawater heat-exchange stations to insulate urban neighborhoods from winter grid volatility.",
    author: "Elena Vance & Henrik Lindqvist",
    date: "Dec 10, 2026",
    readTime: "6 min read",
    imageUrl: "/src/assets/images/hero_urban_energy_1796906692221.jpg",
    figureCaption: "Fig. 1 — Waterfront civic energy pavilion integrating district heat exchange along the northern harbor.",
    pullQuote:
      "When energy infrastructure becomes visible civic architecture rather than buried concrete, public consent for transition accelerates.",
    paragraphs: [
      "Along the granite quays of Northern Europe's busiest working harbors, a quiet architectural shift is underway. Rather than isolating power distribution behind chain-link fences on industrial outskirts, city planners are embedding thermal exchange stations inside timber-framed public pavilions that double as neighborhood markets and transit hubs.",
      "Data compiled across fourteen port municipalities this autumn indicates that localized seawater heat-pump networks reduced peak winter electricity demand by 38.4 percent compared with legacy district gas boilers. Engineers attribute the gain not solely to turbine efficiency, but to shorter distribution loops and real-time thermal storage beneath public plazas.",
      "Municipal bond desks have taken notice. Infrastructure issuances tied to verifiable neighborhood microgrids cleared institutional auctions at 22 basis points below comparable general-obligation notes during the fourth quarter, signaling durable appetite for resilient urban utilities.",
      "Critics caution that retrofitting nineteenth-century residential blocks remains capital-intensive, particularly where heritage preservation rules restrict exterior insulation. Yet city housing commissioners argue that pairing visible public amenities with grid modernization has lowered permitting friction across every pilot ward.",
    ],
    keyTakeaways: [
      "14 coastal municipalities cut peak winter load by 38.4% through harbor-linked thermal microgrids.",
      "Public-facing timber utility pavilions shortened neighborhood permitting timelines by nearly five months.",
      "Green municipal utility bonds priced 22 bps tighter than general-obligation benchmarks in Q4.",
    ],
  },
  secondaryFeatures: [
    {
      id: "feature-silicon-optics",
      kicker: "Industrial Strategy",
      category: "Economy",
      title: "Precision Photonics Shifts Semiconductor Packaging Toward Glass Substrates",
      deck: "Foundry engineers in Eindhoven and Leuven report 94.2 percent pilot yields as optical interconnects begin replacing copper traces in high-density compute clusters.",
      author: "Arjun Mehta",
      date: "Dec 10, 2026",
      readTime: "5 min read",
      imageUrl: "/src/assets/images/feature_silicon_foundry_1796906692588.jpg",
      figureCaption: "Fig. 2 — Cleanroom optical inspection stage calibrating glass-core lithography alignment.",
      pullQuote:
        "Moving photons instead of electrons across the package substrate breaks the thermal ceiling that has constrained rack density for a decade.",
      paragraphs: [
        "Inside vibration-isolated cleanrooms outside Eindhoven, technicians spend fourteen hours aligning laser waveguides thinner than a red blood cell across rigid borosilicate glass panels. What began as an academic curiosity five years ago has matured into the semiconductor industry's most consequential packaging transition.",
        "Traditional organic substrates warp under the thermal stress of multi-die processors, limiting how tightly memory and logic can sit side by side. Glass-core substrates maintain sub-micron flatness at elevated operating temperatures, allowing co-packaged optics to carry terabits per second with a fraction of copper's resistive heat.",
        "Supply-chain analysts estimate capital equipment orders for glass-panel lithography rose 61 percent year-on-year, reshaping procurement priorities for mid-tier European and East Asian toolmakers ahead of 2027 volume ramps.",
      ],
      keyTakeaways: [
        "Glass-core packaging reached 94.2% pilot wafer yield in Q4 industrial benchmarks.",
        "Optical interconnects cut intra-rack heat dissipation by up to 34% under sustained workloads.",
        "Tooling orders for precision glass lithography climbed 61% year-on-year.",
      ],
    },
    {
      id: "feature-ocean-observatory",
      kicker: "Marine Telemetry",
      category: "Science",
      title: "Autonomous North Atlantic Vessels Map Abyssal Currents at Three-Kilometer Depth",
      deck: "A six-month acoustic mooring campaign reveals sharper seasonal eddies along the subpolar gyre, prompting climate modelers to recalibrate deep heat uptake.",
      author: "Dr. Clara Soriano",
      date: "Dec 10, 2026",
      readTime: "5 min read",
      imageUrl: "/src/assets/images/feature_ocean_research_1796906692879.jpg",
      figureCaption: "Fig. 3 — Research vessel Aurora Discovery retrieving deep acoustic profiling floats in the North Atlantic.",
      pullQuote:
        "The deep ocean is not a passive reservoir; its abyssal eddies respond to surface wind shifts faster than our models previously allowed.",
      paragraphs: [
        "Rolling through slate-gray swells four hundred nautical miles south of Iceland, the research vessel Aurora Discovery completed its final autumn recovery of autonomous benthic floats this week. Stored inside titanium pressure housings are eighteen million pressure, salinity, and acoustic velocity readings gathered 3,200 meters below the surface.",
        "Preliminary synthesis shows abyssal water temperatures drifting upward by 0.41 degrees Celsius relative to the 1995–2010 baseline—a modest figure on land, yet representing an immense reservoir of stored thermal energy. Equally striking is the speed of deep current oscillations, which shifted direction within weeks of major atmospheric blocking events.",
        "Oceanographers from seven participating institutes plan to release the open calibration dataset in January, giving meteorological agencies higher-resolution boundary conditions for multi-season Atlantic storm forecasts.",
      ],
      keyTakeaways: [
        "18 million deep-ocean telemetry points collected at 3,200m across the subpolar gyre.",
        "Abyssal baseline temperatures show a +0.41°C shift over historical 1995–2010 benchmarks.",
        "Open calibration datasets will integrate into seasonal storm-track models in January 2027.",
      ],
    },
    {
      id: "feature-limestone-archives",
      kicker: "Cultural Heritage",
      category: "Culture",
      title: "Daylight Conservation Reshapes How European Museums Protect Paper Manuscripts",
      deck: "Curators are replacing windowless black-box galleries with calibrated limestone cloisters that filter ultraviolet rays while restoring natural spatial rhythm.",
      author: "Sora Takahashi",
      date: "Dec 10, 2026",
      readTime: "4 min read",
      imageUrl: "/src/assets/images/feature_cultural_archive_1796906692445.jpg",
      figureCaption: "Fig. 4 — Restored limestone cloister gallery using laminated UV-filtering glazing and diffused courtyard bounce light.",
      pullQuote:
        "Readers understand a fifteenth-century folio differently when the light on the vellum shifts gently with the passing afternoon.",
      paragraphs: [
        "For half a century, strict conservation orthodoxy banished rare books and works on paper to subterranean vaults lit exclusively by low-kelvin spotlights. While effective at arresting pigment fade, the windowless bunkers often left visitors fatigued and disconnected from the architectural fabric of historic institutions.",
        "A new generation of museum architects is challenging that binary. By pairing triple-laminated spectral glazing with pale limestone wall finishes that bounce indirect courtyard light, renovated cloisters now hold ultraviolet radiation below 10 microwatts per lumen while preserving the quiet cadence of natural daylight.",
        "Attendance records from three newly reopened archival wings show average visitor dwell time rose by 44 percent, suggesting that gentle sensory comfort deepens engagement with dense historical scholarship.",
      ],
      keyTakeaways: [
        "Spectral-filtering limestone galleries keep UV exposure below 10 microwatts per lumen.",
        "Natural bounce lighting eliminates harsh spotlight glare on fragile archival paper.",
        "Visitor dwell time increased 44% across three daylight-renovated manuscript wings.",
      ],
    },
  ],
  wireDispatches: [
    {
      id: "wire-central-bank-liquidity",
      kicker: "Monetary Policy",
      category: "Policy",
      title: "Reserve Governors Coordinate Cross-Border Collateral Rules for Green Sovereign Debt",
      deck: "Central clearing desks agree on unified haircut tiers for climate-verified sovereign bonds starting Q1 2027.",
      author: "Monetary Desk · Frankfurt",
      date: "Dec 10, 2026",
      readTime: "3 min read",
      imageUrl: "/src/assets/images/feature_financial_district_1796906693962.jpg",
      figureCaption: "Fig. 5 — European monetary headquarters following the quarterly collateral framework briefing.",
      pullQuote:
        "Standardizing collateral haircuts removes liquidity friction without diluting prudential capital standards.",
      paragraphs: [
        "Central bank liquidity committees across Frankfurt, Zurich, and London published a harmonized collateral schedule Thursday, assigning identical repo haircut tiers to audited green sovereign issuances.",
        "Previously, discrepancies in taxonomy verification forced institutional treasuries to treat cross-border sustainability bonds at a discount during overnight funding windows. The unified framework covers €1.42 trillion in qualifying sovereign paper.",
      ],
      keyTakeaways: [
        "Unified repo haircut tiers take effect across three major clearing jurisdictions in Q1 2027.",
        "Covers €1.42 trillion in audited sovereign sustainability issuances.",
      ],
    },
    {
      id: "wire-freight-rail-electrification",
      kicker: "Trade Corridors",
      category: "Economy",
      title: "Intermodal Freight Operators Expand Overnight Electric Rail Slots Across Alpine Passes",
      deck: "Automated crane yards trim container transfer delays to 19 minutes, lifting cross-border rail share.",
      author: "Logistics Desk · Milan",
      date: "Dec 10, 2026",
      readTime: "3 min read",
      figureCaption: "Dispatch Brief — Intermodal freight electrification metrics.",
      pullQuote:
        "Consistent overnight timetable slots matter more to shippers than headline locomotive speed.",
      paragraphs: [
        "Freight consortiums operating along the Rhine-Alpine corridor added twelve nightly electric traction slots this month after upgrading gantry automation at northern Italian terminals.",
        "Average container dwell time during gauge and locomotive handoffs dropped from 47 minutes to 19 minutes, making overnight rail competitive with long-haul diesel trucking on routes exceeding 450 kilometers.",
      ],
      keyTakeaways: [
        "Terminal container transfer times fell from 47 to 19 minutes.",
        "12 additional overnight electric freight slots open before year-end.",
      ],
    },
    {
      id: "wire-biodegradable-polymers",
      kicker: "Materials Science",
      category: "Science",
      title: "Marine-Safe Cellulose Coatings Replace Fluorinated Barriers in Cold-Chain Packaging",
      deck: "Independent laboratory trials confirm full moisture barrier integrity for 72-hour perishable transit.",
      author: "Science Desk · Zurich",
      date: "Dec 10, 2026",
      readTime: "3 min read",
      figureCaption: "Dispatch Brief — Enzymatic cellulose barrier testing.",
      pullQuote:
        "Eliminating persistent fluorinated coatings requires matching their wet-strength performance at commercial press speeds.",
      paragraphs: [
        "Materials chemists unveiled a plant-derived cellulose dispersion that resists condensation inside refrigerated air-freight cartons without synthetic PFAS binders.",
        "Pilot runs at commercial paper mills achieved standard coating line speeds while breaking down completely within 45 days in standard municipal composting facilities.",
      ],
      keyTakeaways: [
        "Maintains 72-hour cold-chain moisture resistance without PFAS additives.",
        "Composts fully within 45 days under standard municipal conditions.",
      ],
    },
    {
      id: "wire-urban-canopy-census",
      kicker: "Urban Planning",
      category: "World",
      title: "High-Resolution Lidar Census Maps Heat-Island Cooling Gains Across Twelve Capitals",
      deck: "Street-level thermal imaging confirms multi-layered tree canopies lower afternoon pavement temperatures by 6.8°C.",
      author: "Urban Desk · Lisbon",
      date: "Dec 10, 2026",
      readTime: "3 min read",
      figureCaption: "Dispatch Brief — Urban thermal lidar survey.",
      pullQuote:
        "Continuous shaded corridors outperform isolated pocket parks in lowering pedestrian heat stress.",
      paragraphs: [
        "A coordinated aerial lidar and thermal camera survey across twelve European and Mediterranean capitals found that continuous street-tree corridors cut afternoon asphalt surface temperatures by up to 6.8 degrees Celsius.",
        "City engineers are using the street-by-street map to prioritize permeable paving and native shade plantings along transit waiting zones ahead of summer 2027.",
      ],
      keyTakeaways: [
        "Continuous street canopies cut pavement heat by up to 6.8°C.",
        "Survey guides 2027 municipal transit-corridor cooling budgets.",
      ],
    },
    {
      id: "wire-digital-preservation-accord",
      kicker: "Public Records",
      category: "Policy",
      title: "National Libraries Adopt Open PDF/A-4 Archival Mandate for Parliamentary Filings",
      deck: "Standardized long-term document encoding ensures legislative appendices remain machine-readable without proprietary viewers.",
      author: "Policy Desk · Stockholm",
      date: "Dec 10, 2026",
      readTime: "3 min read",
      figureCaption: "Dispatch Brief — Parliamentary archival standards.",
      pullQuote:
        "Democratic accountability depends on citizens being able to parse public records decades after software vendors vanish.",
      paragraphs: [
        "Eight national library networks ratified an updated archival preservation rule requiring all ministerial whitepapers and budget tables to publish in self-contained PDF/A-4 format with embedded font and semantic structure trees.",
        "Civic data researchers welcomed the mandate, noting that clean structural tagging slashes extraction errors when auditing public procurement contracts.",
      ],
      keyTakeaways: [
        "Eight national libraries adopt mandatory PDF/A-4 semantic tagging.",
        "Eliminates font substitution and table-parsing loss in public budget audits.",
      ],
    },
  ],
};
