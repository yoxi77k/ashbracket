const express = require('express');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const app = express();
const PORT = process.env.PORT || 3000;
const DATA_FILE = path.join(__dirname, 'data.json');

// You can override the owner password with an OWNER_PASSWORD environment
// variable on Render instead of hardcoding it here.
const OWNER_PASSWORD = process.env.OWNER_PASSWORD || 'Ashgoat';

app.use(express.json({ limit: '5mb' }));
app.use(express.static(path.join(__dirname, 'public')));

// In-memory set of valid owner session tokens (reset when the server restarts)
const validTokens = new Set();

function readData() {
  try {
    return JSON.parse(fs.readFileSync(DATA_FILE, 'utf-8'));
  } catch (err) {
    const fresh = { players: [], bracketGenerated: false, rounds: [] };
    fs.writeFileSync(DATA_FILE, JSON.stringify(fresh, null, 2));
    return fresh;
  }
}

function writeData(data) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));
}

function requireOwner(req, res, next) {
  const auth = req.headers.authorization || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : null;
  if (!token || !validTokens.has(token)) {
    return res.status(401).json({ error: 'Not authorized' });
  }
  next();
}

function roundName(index, totalRounds) {
  const fromEnd = totalRounds - index;
  if (fromEnd === 1) return 'Final';
  if (fromEnd === 2) return 'Semifinals';
  if (fromEnd === 3) return 'Quarterfinals';
  if (fromEnd === 4) return 'Round of 16';
  return `Round ${index + 1}`;
}

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function makeMatchId() {
  return crypto.randomBytes(4).toString('hex');
}

function buildRounds(players) {
  const shuffled = shuffle(players);
  const totalRounds = Math.log2(shuffled.length);
  const rounds = [];

  const firstRound = [];
  for (let i = 0; i < shuffled.length; i += 2) {
    firstRound.push({
      id: makeMatchId(),
      player1: shuffled[i],
      player2: shuffled[i + 1],
      winner: null,
      reportedWinner: null,
      confirmations: {},
      status: 'pending'
    });
  }
  rounds.push({ name: roundName(0, totalRounds), matches: firstRound });

  let previousCount = firstRound.length;
  for (let r = 1; r < totalRounds; r++) {
    const matches = [];
    for (let i = 0; i < previousCount / 2; i++) {
      matches.push({
        id: makeMatchId(),
        player1: null,
        player2: null,
        winner: null,
        reportedWinner: null,
        confirmations: {},
        status: 'waiting'
      });
    }
    rounds.push({ name: roundName(r, totalRounds), matches });
    previousCount = matches.length;
  }

  return rounds;
}

function findMatch(rounds, matchId) {
  for (let r = 0; r < rounds.length; r++) {
    const idx = rounds[r].matches.findIndex((m) => m.id === matchId);
    if (idx !== -1) return { roundIndex: r, matchIndex: idx, match: rounds[r].matches[idx] };
  }
  return null;
}

function advanceWinner(rounds, roundIndex, matchIndex, winner) {
  if (roundIndex + 1 >= rounds.length) return; // this was the final
  const nextMatchIndex = Math.floor(matchIndex / 2);
  const nextMatch = rounds[roundIndex + 1].matches[nextMatchIndex];
  if (matchIndex % 2 === 0) {
    nextMatch.player1 = winner;
  } else {
    nextMatch.player2 = winner;
  }
  if (nextMatch.player1 && nextMatch.player2) {
    nextMatch.status = 'pending';
  }
}

// ---------------------------------------------------------------------------
// Public routes
// ---------------------------------------------------------------------------

app.get('/api/state', (req, res) => {
  res.json(readData());
});

app.post('/api/register', (req, res) => {
  const data = readData();
  if (data.bracketGenerated) {
    return res.status(400).json({ error: 'Registrations are closed, the bracket has already been generated.' });
  }
  const { name, image } = req.body || {};
  if (!name || !name.trim()) {
    return res.status(400).json({ error: 'A player name is required.' });
  }
  const player = {
    id: crypto.randomBytes(5).toString('hex'),
    name: name.trim().slice(0, 30),
    image: typeof image === 'string' ? image.slice(0, 2000000) : ''
  };
  data.players.push(player);
  writeData(data);
  res.json(player);
});

app.post('/api/report-result', (req, res) => {
  const data = readData();
  const { matchId, winnerId } = req.body || {};
  const found = findMatch(data.rounds, matchId);
  if (!found) return res.status(404).json({ error: 'Match not found.' });
  const { match } = found;
  if (!match.player1 || !match.player2) {
    return res.status(400).json({ error: 'This match is not ready yet.' });
  }
  if (winnerId !== match.player1.id && winnerId !== match.player2.id) {
    return res.status(400).json({ error: 'Invalid winner.' });
  }
  match.reportedWinner = winnerId;
  match.confirmations = {};
  match.status = 'awaiting-confirmation';
  writeData(data);
  res.json(match);
});

app.post('/api/confirm-result', (req, res) => {
  const data = readData();
  const { matchId, playerId } = req.body || {};
  const found = findMatch(data.rounds, matchId);
  if (!found) return res.status(404).json({ error: 'Match not found.' });
  const { roundIndex, matchIndex, match } = found;

  if (!match.reportedWinner) {
    return res.status(400).json({ error: 'No result has been reported for this match yet.' });
  }
  if (playerId !== match.player1.id && playerId !== match.player2.id) {
    return res.status(400).json({ error: 'This player is not part of the match.' });
  }

  match.confirmations[playerId] = true;

  const bothConfirmed = match.confirmations[match.player1.id] && match.confirmations[match.player2.id];
  if (bothConfirmed) {
    const winner = match.player1.id === match.reportedWinner ? match.player1 : match.player2;
    match.winner = winner;
    match.status = 'confirmed';
    advanceWinner(data.rounds, roundIndex, matchIndex, winner);
  }

  writeData(data);
  res.json(match);
});

// ---------------------------------------------------------------------------
// Owner-only routes
// ---------------------------------------------------------------------------

app.post('/api/login', (req, res) => {
  const { password } = req.body || {};
  if (password !== OWNER_PASSWORD) {
    return res.status(401).json({ error: 'Incorrect password' });
  }
  const token = crypto.randomBytes(24).toString('hex');
  validTokens.add(token);
  res.json({ token });
});

app.get('/api/verify', requireOwner, (req, res) => {
  res.json({ ok: true });
});

app.post('/api/owner/delete-player', requireOwner, (req, res) => {
  const data = readData();
  const { playerId } = req.body || {};
  data.players = data.players.filter((p) => p.id !== playerId);

  if (data.bracketGenerated) {
    data.rounds.forEach((round) => {
      round.matches.forEach((match) => {
        ['player1', 'player2'].forEach((slot) => {
          if (match[slot] && match[slot].id === playerId) {
            match[slot] = null;
            match.winner = null;
            match.reportedWinner = null;
            match.confirmations = {};
            match.status = 'waiting';
          }
        });
      });
    });
  }

  writeData(data);
  res.json({ ok: true });
});

app.post('/api/owner/generate-bracket', requireOwner, (req, res) => {
  const data = readData();
  const n = data.players.length;
  const isPowerOfTwo = n >= 2 && (n & (n - 1)) === 0;
  if (!isPowerOfTwo) {
    return res.status(400).json({ error: 'The number of players must be a power of two (2, 4, 8, 16...) to generate a bracket.' });
  }
  data.rounds = buildRounds(data.players);
  data.bracketGenerated = true;
  writeData(data);
  res.json(data);
});

app.post('/api/owner/set-result', requireOwner, (req, res) => {
  const data = readData();
  const { matchId, winnerId } = req.body || {};
  const found = findMatch(data.rounds, matchId);
  if (!found) return res.status(404).json({ error: 'Match not found.' });
  const { roundIndex, matchIndex, match } = found;
  if (!match.player1 || !match.player2) {
    return res.status(400).json({ error: 'This match is not ready yet.' });
  }
  let winner = null;
  if (match.player1.id === winnerId) winner = match.player1;
  if (match.player2.id === winnerId) winner = match.player2;
  if (!winner) return res.status(400).json({ error: 'Invalid winner.' });

  match.winner = winner;
  match.reportedWinner = winnerId;
  match.confirmations = { [match.player1.id]: true, [match.player2.id]: true };
  match.status = 'confirmed';
  advanceWinner(data.rounds, roundIndex, matchIndex, winner);

  writeData(data);
  res.json(match);
});

app.post('/api/owner/reset-bracket', requireOwner, (req, res) => {
  const data = readData();
  data.rounds = [];
  data.bracketGenerated = false;
  writeData(data);
  res.json(data);
});

app.post('/api/owner/reset-all', requireOwner, (req, res) => {
  const data = { players: [], bracketGenerated: false, rounds: [] };
  writeData(data);
  res.json(data);
});

app.listen(PORT, () => {
  console.log(`Tournament bracket server running on port ${PORT}`);
});
