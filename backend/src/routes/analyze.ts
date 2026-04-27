import { Router, Request, Response } from 'express';
import Anthropic from '@anthropic-ai/sdk';
import { FloorplanData, Room } from '../types';

const router = Router();

const ROOM_COLORS = [
  '#4ECDC4', '#A78BFA', '#F6D860', '#FF8B64', '#74B9FF',
  '#55EFC4', '#FD79A8', '#FDCB6E', '#6C5CE7', '#00CEC9',
  '#E17055', '#81ECEC',
];

const FLOORPLAN_PROMPT = `You are an expert architectural analyst. Carefully study this floor plan image and extract precise structural data as a single JSON object.

Return ONLY valid JSON — no markdown, no explanation, no code fences. Output must be parseable by JSON.parse().

━━━ STEP 1 — READ LABELED DIMENSIONS FIRST ━━━
Before placing any coordinates, scan every room label for dimension text (e.g. "11'3\"×11'8''" or "8'4\"×16'").
Convert each to meters using:  feet × 0.3048 + inches × 0.0254
Examples:
  11'3"  → 11×0.3048 + 3×0.0254 = 3.429 m
  11'8"  → 11×0.3048 + 8×0.0254 = 3.556 m
  8'4"   → 8×0.3048  + 4×0.0254 = 2.642 m
  16'    → 16×0.3048            = 4.877 m
These converted values are the AUTHORITATIVE width/depth of that room. The polygon for that room must be exactly that size — do not estimate visually when a label is present.

━━━ STEP 2 — COORDINATE SYSTEM ━━━
- Origin (0,0) = bottom-left corner of the building footprint
- X increases rightward, Y increases upward
- All units in meters
- Place rooms so labeled dimensions match exactly and adjacent rooms share wall coordinates

━━━ STEP 3 — ROOM POLYGONS ━━━
1. Use the labeled dimension as the room's exact width × depth.
2. For non-rectangular rooms (L-shape, etc.) use as many vertices as needed.
3. Adjacent rooms MUST share exact wall coordinates — no gaps, no overlaps.
4. List vertices counter-clockwise.
5. Include every labeled space as a separate room entry.
6. If a staircase symbol is visible (zigzag lines with an arrow, labeled "Up", "Dn", or "Stairs"), include it as a room entry with name "Stairs" and a polygon covering the stair footprint.

━━━ STEP 4 — WALLS (PHYSICAL WALLS ONLY — READ CAREFULLY) ━━━
The walls array MUST contain ONLY segments where a solid, thick, drawn wall line is clearly visible in the image.

NEVER add a wall for:
- The boundary between two adjacent rooms that share an open edge (no drawn line between them)
- Kitchen ↔ Dining Room open connections
- Dining Room ↔ Living Room / Great Room open connections
- Living Room ↔ Foyer / Entry open connections
- Any two rooms labeled as "open to" each other
- Doorways, archways, or cased openings — these are openings, not walls
- Any location where a door symbol is drawn (the wall has a gap there)

ONLY add a wall where:
- A thick double-line or solid black line is DRAWN in the image at that exact location
- The line clearly represents a physical wall, not just a room boundary label

Ask yourself for each potential wall segment: "Can I see an actual drawn wall line here in the image?" If the answer is not a definite YES, do not add it.

Exterior walls: thickness 0.25 m, isExterior: true
Interior walls with a visible drawn wall line: thickness 0.10 m, isExterior: false

━━━ STEP 5 — UNLABELED ROOMS ━━━
If a room has no labeled dimensions, estimate from standard sizes:
  Bedroom 10–14 m² | Primary Bedroom 14–18 m² | Living/Great Room 22–35 m²
  Kitchen 10–18 m² | Full Bath 6–10 m² | Half Bath 3–5 m²
  Closet 2–5 m² | W.I.C. 4–8 m² | Laundry 4–6 m²

━━━ JSON STRUCTURE ━━━
{
  "defaultCeilingHeight": <number, meters, default 2.7>,
  "scale": 1,
  "totalArea": <number, sum of all room areas m²>,
  "buildingWidth": <number, meters>,
  "buildingLength": <number, meters>,
  "rooms": [
    {
      "id": "room_1",
      "name": <string, exact label from image>,
      "polygon": [{"x": <number>, "y": <number>}, ...],
      "area": <number, m²>
    }
  ],
  "walls": [
    {
      "id": "wall_1",
      "start": {"x": <number>, "y": <number>},
      "end": {"x": <number>, "y": <number>},
      "thickness": <number, meters>,
      "isExterior": <boolean>
    }
  ],
  "doors": [
    {
      "id": "door_1",
      "position": {"x": <number>, "y": <number>},
      "width": <number, meters, typical 0.9>,
      "rotation": <number, degrees 0–360>
    }
  ],
  "windows": [
    {
      "id": "window_1",
      "position": {"x": <number>, "y": <number>},
      "width": <number, meters, typical 1.2>,
      "rotation": <number, degrees>,
      "sillHeight": <number, meters, default 0.9>
    }
  ]
}

Final check before outputting: (1) every labeled dimension must match the polygon size, (2) walls array contains ONLY physically drawn wall lines — zero walls for open kitchen/dining/living connections, (3) adjacent polygons share exact coordinates, (4) every door symbol visible in the image has a corresponding entry in the doors array with correct position and rotation.`;

type SupportedMediaType = 'image/jpeg' | 'image/png' | 'image/gif' | 'image/webp';

function detectMediaType(base64: string): SupportedMediaType {
  if (base64.startsWith('/9j/'))        return 'image/jpeg';
  if (base64.startsWith('iVBORw0KGgo')) return 'image/png';
  if (base64.startsWith('R0lGOD'))      return 'image/gif';
  if (base64.startsWith('UklGR'))       return 'image/webp';
  return 'image/jpeg';
}

router.post('/', async (req: Request, res: Response): Promise<void> => {
  let { image } = req.body;

  if (!image || typeof image !== 'string') {
    res.status(400).json({ error: 'Request body must include a base64-encoded image string' });
    return;
  }

  // Strip data URI prefix if the client accidentally included it
  image = image.replace(/^data:image\/[a-z]+;base64,/i, '');

  const mediaType = detectMediaType(image);

  const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

  try {
    // ── Quick validation: confirm this is a floor plan ────────────────────────
    const validation = await client.messages.create({
      model: 'claude-haiku-4-5-20251001',
      max_tokens: 64,
      messages: [
        {
          role: 'user',
          content: [
            {
              type: 'image',
              source: { type: 'base64', media_type: mediaType, data: image },
            },
            {
              type: 'text',
              text: 'Is this image a floor plan or architectural drawing showing the layout of rooms in a building? Reply with only YES or NO.',
            },
          ],
        },
      ],
    });

    const validationText = validation.content.find(c => c.type === 'text');
    const answer = validationText?.type === 'text' ? validationText.text.trim().toUpperCase() : '';
    if (!answer.startsWith('YES')) {
      res.status(400).json({
        error: 'The image does not appear to be a floor plan. Please upload a top-down architectural drawing showing room layouts.',
      });
      return;
    }

    // ── Full analysis ─────────────────────────────────────────────────────────
    const message = await client.messages.create({
      model: 'claude-opus-4-7',
      max_tokens: 16000,
      messages: [
        {
          role: 'user',
          content: [
            {
              type: 'image',
              source: {
                type: 'base64',
                media_type: mediaType,
                data: image,
              },
            },
            {
              type: 'text',
              text: FLOORPLAN_PROMPT,
            },
          ],
        },
      ],
    });

    const textContent = message.content.find((c) => c.type === 'text');
    if (!textContent || textContent.type !== 'text') {
      res.status(500).json({ error: 'No text response from AI model' });
      return;
    }

    let rawText = textContent.text.trim();

    // Strip markdown fences if the model wrapped the JSON
    rawText = rawText.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');

    let floorplan: FloorplanData;
    try {
      floorplan = JSON.parse(rawText);
    } catch {
      console.error('Failed to parse AI response:', rawText.slice(0, 500));
      res.status(500).json({ error: 'AI returned invalid JSON', raw: rawText.slice(0, 500) });
      return;
    }

    // Assign distinct colors to rooms
    floorplan.rooms = floorplan.rooms.map((room: Room, idx: number) => ({
      ...room,
      color: room.color ?? ROOM_COLORS[idx % ROOM_COLORS.length],
    }));

    // Ensure required arrays exist
    floorplan.walls = floorplan.walls ?? [];
    floorplan.doors = floorplan.doors ?? [];
    floorplan.windows = floorplan.windows ?? [];
    floorplan.defaultCeilingHeight = floorplan.defaultCeilingHeight ?? 2.7;
    floorplan.scale = floorplan.scale ?? 1;

    res.json({ floorplan });
  } catch (err) {
    console.error('Analyze error:', err);
    const message = err instanceof Error ? err.message : 'Unknown error';
    res.status(500).json({ error: message });
  }
});

export default router;
