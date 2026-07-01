require("dotenv").config();

const express = require("express");
const session = require("express-session");
const passport = require("passport");
const SteamStrategy = require("passport-steam").Strategy;
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;
const STEAM_API_KEY = process.env.STEAM_API_KEY;
const BASE_URL = process.env.BASE_URL || `http://localhost:${PORT}`;

// Passport
passport.serializeUser((user, done) => done(null, user));
passport.deserializeUser((user, done) => done(null, user));

passport.use(new SteamStrategy(
  {
    returnURL: `${BASE_URL}/auth/steam/return`,
    realm: BASE_URL,
    apiKey: STEAM_API_KEY,
  },
  (identifier, profile, done) => {
    const user = {
      id: profile.id,
      displayName: profile.displayName,
      avatar: profile.photos?.[2]?.value ?? profile.photos?.[0]?.value ?? null,
    };
    return done(null, user);
  }
));

// Middleware
app.use(session({
  secret: process.env.SESSION_SECRET || "trophy-dev-secret",
  resave: false,
  saveUninitialized: false,
  cookie: { maxAge: 7 * 24 * 60 * 60 * 1000 },
}));
app.use(passport.initialize());
app.use(passport.session());
app.use(express.static(path.join(__dirname, "public")));

// Auth
app.get("/auth/steam", passport.authenticate("steam", { failureRedirect: "/" }));

app.get(
  "/auth/steam/return",
  passport.authenticate("steam", { failureRedirect: "/" }),
  (req, res) => res.redirect("/")
);

app.get("/auth/logout", (req, res) => {
  req.logout(() => res.redirect("/"));
});

function requireAuth(req, res, next) {
  if (!req.user) return res.status(401).json({ error: "Not authenticated" });
  next();
}

// API: current user
app.get("/api/me", (req, res) => res.json(req.user ?? null));

// API: owned games
app.get("/api/games", requireAuth, async (req, res) => {
  try {
    const url = new URL("https://api.steampowered.com/IPlayerService/GetOwnedGames/v0001/");
    url.searchParams.set("key", STEAM_API_KEY);
    url.searchParams.set("steamid", req.user.id);
    url.searchParams.set("include_appinfo", "1");
    url.searchParams.set("include_played_free_games", "1");
    url.searchParams.set("format", "json");

    const resp = await fetch(url);
    if (!resp.ok) throw new Error(`Steam API ${resp.status}`);

    const data = await resp.json();
    const games = data.response?.games ?? [];
    games.sort((a, b) => (b.playtime_forever ?? 0) - (a.playtime_forever ?? 0));
    res.json(games);
  } catch (err) {
    console.error("[games]", err.message);
    res.status(502).json({ error: "Failed to fetch games from Steam" });
  }
});

// API: achievements for a game
app.get("/api/games/:appId/achievements", requireAuth, async (req, res) => {
  const { appId } = req.params;

  try {
    const targetId = req.query.steamid || req.user.id;
    const [playerResp, schemaResp] = await Promise.all([
      fetch(
        `https://api.steampowered.com/ISteamUserStats/GetPlayerAchievements/v0001/` +
        `?key=${STEAM_API_KEY}&steamid=${targetId}&appid=${appId}&l=english`
      ),
      fetch(
        `https://api.steampowered.com/ISteamUserStats/GetSchemaForGame/v0002/` +
        `?key=${STEAM_API_KEY}&appid=${appId}&l=english`
      ),
    ]);

    const playerData = await playerResp.json();
    const schemaData = await schemaResp.json();

    if (!playerData.playerstats?.success) {
      return res.json({
        achievements: [],
        total: 0,
        unlocked: 0,
        error: playerData.playerstats?.error ?? "No achievement data",
      });
    }

    const playerAchievements = playerData.playerstats.achievements ?? [];
    const schemaAchievements = schemaData.game?.availableGameStats?.achievements ?? [];

    const schemaMap = Object.fromEntries(schemaAchievements.map(a => [a.name, a]));

    const achievements = playerAchievements.map(pa => {
      const schema = schemaMap[pa.apiname] ?? {};
      const isHidden = schema.hidden === 1 && !pa.achieved;
      return {
        apiname: pa.apiname,
        achieved: pa.achieved === 1,
        unlocktime: pa.unlocktime ?? 0,
        name: isHidden ? "Hidden Achievement" : (schema.displayName || pa.apiname),
        description: isHidden ? "Unlock to reveal" : (schema.description || ""),
        icon: pa.achieved ? (schema.icon || "") : (schema.icongray || schema.icon || ""),
        hidden: isHidden,
      };
    });

    achievements.sort((a, b) => {
      if (a.achieved !== b.achieved) return b.achieved - a.achieved;
      if (a.achieved) return b.unlocktime - a.unlocktime;
      return a.name.localeCompare(b.name);
    });

    const unlocked = achievements.filter(a => a.achieved).length;

    res.json({
      achievements,
      total: achievements.length,
      unlocked,
      gameName: playerData.playerstats.gameName ?? null,
    });
  } catch (err) {
    console.error("[achievements]", err.message);
    res.status(502).json({ error: "Failed to fetch achievements from Steam" });
  }
});


// API: friends list with profile info
app.get("/api/friends", requireAuth, async (req, res) => {
  try {
    const listResp = await fetch(
      `https://api.steampowered.com/ISteamUser/GetFriendList/v0001/` +
      `?key=${STEAM_API_KEY}&steamid=${req.user.id}&relationship=friend`
    );
    const listData = await listResp.json();

    if (!listData.friendslist) {
      return res.json({ friends: [], error: "friends_private" });
    }

    const ids = listData.friendslist.friends.map(f => f.steamid);
    if (!ids.length) return res.json({ friends: [] });

    // GetPlayerSummaries accepts up to 100 ids at once
    const profiles = [];
    for (let i = 0; i < ids.length; i += 100) {
      const batch = ids.slice(i, i + 100).join(",");
      const pResp = await fetch(
        `https://api.steampowered.com/ISteamUser/GetPlayerSummaries/v0002/` +
        `?key=${STEAM_API_KEY}&steamids=${batch}`
      );
      const pData = await pResp.json();
      profiles.push(...(pData.response?.players ?? []));
    }

    const friends = profiles
      .map(p => ({ id: p.steamid, displayName: p.personaname, avatar: p.avatarfull || p.avatar }))
      .sort((a, b) => a.displayName.localeCompare(b.displayName));

    res.json({ friends });
  } catch (err) {
    console.error("[friends]", err.message);
    res.status(502).json({ error: "Failed to fetch friends" });
  }
});

// API: friend's owned games
app.get("/api/friends/:friendId/games", requireAuth, async (req, res) => {
  try {
    const url = new URL("https://api.steampowered.com/IPlayerService/GetOwnedGames/v0001/");
    url.searchParams.set("key", STEAM_API_KEY);
    url.searchParams.set("steamid", req.params.friendId);
    url.searchParams.set("include_appinfo", "1");
    url.searchParams.set("include_played_free_games", "1");
    url.searchParams.set("format", "json");

    const resp = await fetch(url);
    if (!resp.ok) throw new Error(`Steam API ${resp.status}`);
    const data = await resp.json();

    // When a friend's "Game details" privacy is not public, Steam omits the
    // `games` key entirely (even though the friends list itself is public).
    if (!data.response || data.response.games === undefined) {
      return res.json({ games: [], error: "games_private" });
    }

    res.json({ games: data.response.games });
  } catch (err) {
    console.error("[friend-games]", err.message);
    res.status(502).json({ error: "Failed to fetch friend games" });
  }
});
// API: global achievement percentages (public endpoint, no auth needed beyond session)
app.get("/api/games/:appId/global-stats", requireAuth, async (req, res) => {
  try {
    const resp = await fetch(
      `https://api.steampowered.com/ISteamUserStats/GetGlobalAchievementPercentagesForApp/v0002/` +
      `?key=${STEAM_API_KEY}&gameid=${req.params.appId}&format=json`
    );
    const data = await resp.json();
    const percentages = Object.fromEntries(
      (data.achievementpercentages?.achievements ?? []).map(a => [a.name, a.percent])
    );
    res.json({ percentages });
  } catch (err) {
    console.error("[global-stats]", err.message);
    res.json({ percentages: {} });
  }
});

// API: public player profile (no auth required)
app.get("/api/public/:steamid", async (req, res) => {
  try {
    const resp = await fetch(
      `https://api.steampowered.com/ISteamUser/GetPlayerSummaries/v0002/?key=${STEAM_API_KEY}&steamids=${req.params.steamid}`
    );
    const data = await resp.json();
    const player = data.response?.players?.[0];
    if (!player) return res.status(404).json({ error: "Player not found" });
    res.json({ id: player.steamid, displayName: player.personaname, avatar: player.avatarfull || player.avatar || null });
  } catch (err) {
    console.error("[public-profile]", err.message);
    res.status(502).json({ error: "Failed to fetch player" });
  }
});

// API: public player games (no auth required)
app.get("/api/public/:steamid/games", async (req, res) => {
  try {
    const url = new URL("https://api.steampowered.com/IPlayerService/GetOwnedGames/v0001/");
    url.searchParams.set("key", STEAM_API_KEY);
    url.searchParams.set("steamid", req.params.steamid);
    url.searchParams.set("include_appinfo", "1");
    url.searchParams.set("include_played_free_games", "1");
    url.searchParams.set("format", "json");
    const resp = await fetch(url);
    if (!resp.ok) throw new Error(`Steam API ${resp.status}`);
    const data = await resp.json();
    if (!data.response || data.response.games === undefined)
      return res.json({ games: [], error: "games_private" });
    const games = data.response.games ?? [];
    games.sort((a, b) => (b.playtime_forever ?? 0) - (a.playtime_forever ?? 0));
    res.json({ games });
  } catch (err) {
    console.error("[public-games]", err.message);
    res.status(502).json({ error: "Failed to fetch games" });
  }
});

// SPA fallback
app.get("*", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

app.listen(PORT, () => {
  console.log(`\nTrophy -> ${BASE_URL}\n`);
  if (!STEAM_API_KEY) console.warn("STEAM_API_KEY is not set - add it to .env\n");
});

