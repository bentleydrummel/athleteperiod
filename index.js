import express from 'express';
import 'dotenv/config';

const app = express();
const PORT = process.env.PORT || 3000;

// Strava API credentials from environment variables
const CLIENT_ID = process.env.STRAVA_CLIENT_ID;
const CLIENT_SECRET = process.env.STRAVA_CLIENT_SECRET;
const REDIRECT_URI = 'http://localhost:' + PORT + '/auth/strava/callback';

// Temporary in-memory storage for your session
let stravaSession = null;

app.use(express.static('public'));

// Redirect to Strava's authorization screen
app.get('/auth/strava', (req, res) => {
  const params = new URLSearchParams({
    client_id: CLIENT_ID,
    response_type: 'code',
    redirect_uri: REDIRECT_URI,
    approval_prompt: 'force',
    scope: 'read,activity:read_all'
  });

  const authUrl = 'https://strava.com?' + params.toString();
  res.redirect(authUrl);
});

// Handle Strava's redirect back to your app
app.get('/auth/strava/callback', async (req, res) => {
  const { code, error } = req.query;

  // Check for errors
  if (error || !code) {
    return res.redirect('/?error=access_denied');
  }

  try {
    // Exchange the temporary code for an access token
    const tokenResponse = await fetch('https://strava.com', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        client_id: CLIENT_ID,
        client_secret: CLIENT_SECRET,
        code: code,
        grant_type: 'authorization_code'
      })
    });

    const tokenData = await tokenResponse.json(); // data for token exchange

    // Save token and athlete info
    stravaSession = {
      accessToken: tokenData.access_token,
      athlete: tokenData.athlete
    };

    res.redirect('/');
  } catch (err) {
    console.error('OAuth Error:', err);
    res.redirect('/?error=token_exchange_failed');
  }
});

// API endpoint for Strava stats
app.get('/api/stats', async (req, res) => {
  if (!stravaSession) {
    return res.status(401).json({ linked: false }); // User not linked to Strava
  }

  try {
    const athleteId = stravaSession.athlete.id;
    const statsUrl = 'https://strava.com' + athleteId + '/stats';

    const statsResponse = await fetch(statsUrl, {
      headers: {
        Authorization: 'Bearer ' + stravaSession.accessToken
      }
    });

    const stats = await statsResponse.json();
    res.json({
      linked: true,
      athlete: stravaSession.athlete,
      stats: stats
    });
  } catch (err) {
    console.error('Error fetching Strava stats:', err);
    res.status(500).json({ error: 'Failed to fetch Strava stats' });
  }
});

app.listen(PORT, () => {
  console.log('Server running at http://localhost:' + PORT);
});
