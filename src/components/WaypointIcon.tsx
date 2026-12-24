import { CircleParking, Coffee, Cross, Droplet, Eye, MapPin, Mountain, Tent, TriangleAlert, Utensils } from "lucide-react";
import { waypointType } from "@/lib/waypointTypes";

// One icon per waypoint type; a plain waypoint (or one with a symbol we don't
// know) gets the pin.
export default function WaypointIcon({ sym, className }: { sym?: string; className?: string }) {
  const props = { className, "aria-hidden": true } as const;
  switch (waypointType({ sym })?.id) {
    case "water":
      return <Droplet {...props} />;
    case "aid":
      return <Coffee {...props} />;
    case "food":
      return <Utensils {...props} />;
    case "first-aid":
      return <Cross {...props} />;
    case "summit":
      return <Mountain {...props} />;
    case "viewpoint":
      return <Eye {...props} />;
    case "camp":
      return <Tent {...props} />;
    case "parking":
      return <CircleParking {...props} />;
    case "danger":
      return <TriangleAlert {...props} />;
    default:
      return <MapPin {...props} />;
  }
}
