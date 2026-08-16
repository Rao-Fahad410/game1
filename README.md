# Ridge Runner 3D

Real-time multiplayer 3D hill-climb racing. Same lobby/server setup as
Redrock Rally Online — if you already deployed that one, this works exactly
the same way.

## What's different from the last game

- Full 3D scene (Three.js) with real vehicle physics (Cannon.js): suspension,
  wheel raycasting, gravity, flips — the classic Hill Climb Racing feel.
- One long point-to-point hill course (flat pads at the very start and
  finish, rolling hills in between) instead of a lap-based loop.
- The signature Hill Climb mechanic: while your car is airborne (no wheels
  touching ground), Up/Down tilts the car nose-up/nose-down so you can land
  safely instead of just steering.
- Press **R** any time to reset your car back to its last upright,
  grounded position — a safety net if you land upside down in a ditch.
- 4 vehicles with different weight/power/stability trade-offs.

## Run it locally

```bash
npm install
npm start
```

Open `http://localhost:3000` yourself, your friend (same Wi-Fi) opens
`http://<your-LAN-IP>:3000`. Same room code, ready up, host starts.

## Deploy so a friend anywhere can join

Identical process to Redrock Rally Online:
1. Push this folder's contents to a GitHub repo (make sure `package.json`
   ends up at the repo root, not nested in a subfolder).
2. Render.com → New → Web Service → connect the repo.
3. Build command: `npm install` · Start command: `npm start` · Free tier.
4. Deploy, grab the public URL, share it.

## A heads-up on testing

This was built and syntax-verified in an environment with no browser/GPU
available, so the 3D physics couldn't be visually test-driven before
handing it to you. The vehicle physics follow Cannon.js's standard,
well-documented RaycastVehicle pattern, but two things are the most likely
to need a one-line tweak once you actually drive it:

- **If the car reverses when you press Up** (drives backward instead of
  forward): open `public/index.html`, find `const ENGINE_SIGN = -1;` near
  the top of the `<script>` block, and change it to `1`.
- **If tilting in the air feels backwards** (Up tips you the wrong way
  mid-jump): find `const AIR_TILT_SIGN = 1;` right below it and change it
  to `-1`.

Nothing else needs touching for either fix. Everything else (terrain,
camera, lobby, multiplayer sync) has no direction ambiguity and should just
work as intended.

## Known limitations (kept simple on purpose)

- One race format: point-to-point to the finish flag, fastest time wins.
- No fuel/coins/obstacles yet — pure terrain-driven hill climbing.
- Same trust-based multiplayer model as before: each client reports its
  own position; there's no server-side physics validation. Fine for
  friends, not for a public leaderboard product.
- Opponents' cars are visual-only puppets driven by network updates (no
  physics simulated for them on your machine) — they won't collide with
  your car, they'll just visually pass through. This keeps things simple
  and avoids a much harder server-authoritative physics problem.

## Ideas if you want to keep extending it

- Add fuel and coin pickups along the hills.
- Add a "ghost" of your own best run to race against solo.
- Swap the point-to-point format for a there-and-back course.
- Add simple car-vs-car collision for opponents (would need switching
  opponents to lightweight kinematic physics bodies).
