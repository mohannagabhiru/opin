
import { Router } from "express";
import rateLimit from "express-rate-limit";
import { searchLocationsController } from "../controllers/location.controller";
import { PhotonGeocodingService } from "../services/photon.service";
import { z } from "zod";

const router = Router();
const photon = new PhotonGeocodingService();
const coordinates = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
});

const locationSearchLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    error: {
      code: "LOCATION_SEARCH_RATE_LIMITED",
      message: "Too many location searches. Try again later.",
    },
  },
});

router.get(
  "/search",
  locationSearchLimiter,
  searchLocationsController
);

router.post("/reverse", locationSearchLimiter, async (req, res) => {
  const point = coordinates.safeParse(req.body);
  if (!point.success) {
    res.status(400).json({ message: "Invalid coordinates." });
    return;
  }
  try {
    const place = await photon.reverse(point.data);
    const area = place?.city ?? place?.locality ?? place?.district ?? place?.county;
    res.json({ label: [area, place?.state].filter(Boolean).join(", ") || place?.country || null });
  } catch {
    res.status(502).json({ message: "Location lookup unavailable." });
  }
});

export default router;
