
import { Router } from "express";
import rateLimit from "express-rate-limit";
import { searchLocationsController } from "../controllers/location.controller";
import { findNearbyPlace, resolveCurrentPlace } from "../services/location.service";
import { z } from "zod";

const router = Router();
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
    res.json(await resolveCurrentPlace(point.data));
  } catch {
    res.status(502).json({ message: "Location lookup unavailable." });
  }
});

router.post("/nearby", locationSearchLimiter, async (req, res) => {
  const position = coordinates.extend({ accuracy: z.number().nonnegative() }).safeParse(req.body);
  if (!position.success) {
    res.status(400).json({ message: "Invalid position." });
    return;
  }
  try {
    res.status(200).json({ location: await findNearbyPlace(position.data) });
  } catch {
    res.status(502).json({ message: "Nearby location lookup unavailable." });
  }
});

export default router;
