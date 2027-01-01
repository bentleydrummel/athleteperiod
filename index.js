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

// 1. Redirect to Strava's authorization screen
app.get('/auth/strava', (req, res) => {
  const params = new URLSearchParams({
    client_id: CLIENT_ID,
    response_type: 'code',
    redirect_uri: REDIRECT_URI,
    approval_prompt: 'force',
    scope: 'read,activity:read_all'
  });

  const authUrl = 'https://www.strava.com/oauth/authorize?' + params.toString();
  res.redirect(authUrl);
});

// 2. Handle Strava's redirect back to your app
app.get('/auth/strava/callback', async (req, res) => {
  const { code, error } = req.query;

  if (error || !code) {
    return res.redirect('/?error=access_denied');
  }

  try {
    const tokenResponse = await fetch('https://www.strava.com/oauth/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        client_id: CLIENT_ID,
        client_secret: CLIENT_SECRET,
        code: code,
        grant_type: 'authorization_code'
      })
    });

    if (!tokenResponse.ok) {
      throw new Error(`Token exchange failed: ${tokenResponse.status}`);
    }

    const tokenData = await tokenResponse.json();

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

// 3. API endpoint for last 30 days of Strava activities
app.get('/api/activities/last-month', async (req, res) => {
  if (!stravaSession || !stravaSession.accessToken) {
    return res.status(401).json({ linked: false });
  }

  try {
    const thirtyDaysAgo = Math.floor(Date.now() / 1000) - (30 * 24 * 60 * 60);
    const url = `https://www.strava.com/api/v3/athlete/activities?after=${thirtyDaysAgo}&per_page=100`;

    const response = await fetch(url, {
      headers: {
        Authorization: 'Bearer ' + stravaSession.accessToken
      }
    });

    if (!response.ok) {
      throw new Error(`Strava API error: ${response.status}`);
    }

    const activities = await response.json();
    res.json({
      linked: true,
      count: activities.length,
      activities
    });
  } catch (err) {
    console.error('Error fetching Strava activities:', err);
    res.status(500).json({ error: 'Failed to fetch Strava activities' });
  }
});

// 4. Start the server
app.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});
