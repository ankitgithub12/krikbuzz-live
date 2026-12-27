# Admin panel

**Why:** give the admin more than the match controls, so there is more to show and a way to deal with abuse.

**Goals:** an admin-only `/admin` page with four tabs.
- Overview: fans signed up, online now, messages, predictions, AI status (warns when chat is being refused).
- Chat: newest messages with Delete and Mute fan.
- Users: search, role, Mute and Unmute.
- Match: pause, resume, restart, bowl, ball speed.

**Rules**
- The server checks the admin role on every admin request.
- A deleted message leaves every fan's screen straight away.
- A muted fan can watch and predict but cannot send chat messages.
- Admins cannot mute themselves or other admins.

**Not doing:** editing scores or predictions by hand (breaks "correct to the ball"); promoting users to admin.

**Approaches**
1. *Separate admin page and `/api/admin` routes* (chosen): one place to guard and to demo.
2. Add controls inside the fan pages: less code, but scattered and easy to leave unguarded.
3. An off-the-shelf admin library: quick tables, but a large dependency that knows nothing about live delivery.

**How (builder's calls)**
- `User.mutedAt`, `Match.ballIntervalMs`: two additive, nullable columns.
- Ball speed is stored so every server uses it: 1 to 10 seconds, default from `BALL_INTERVAL_MS`.
- AI status is what this server process last saw; it resets on restart.
- Deleting removes the row (reactions go with it) and publishes `chat-removed`.
