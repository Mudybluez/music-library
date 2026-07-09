import express from 'express';
import cors from 'cors';
import https from 'https';

const app = express();
const PORT = process.env.PORT || 5002;

app.use(cors());
app.use(express.json());

// Search endpoint querying Archive.org JSON API
app.get('/api/search', (req, res) => {
  const query = req.query.q || '';
  if (!query) {
    return res.json([]);
  }

  // Fetch only opensource audio files in MP3 format
  const archiveUrl = `https://archive.org/advancedsearch.php?q=collection:(opensource_audio)+AND+(title:(${encodeURIComponent(query)})+OR+creator:(${encodeURIComponent(query)}))&fl[]=identifier,title,creator,album,downloads&rows=15&output=json`;

  https.get(archiveUrl, (apiRes) => {
    let data = '';
    apiRes.on('data', (chunk) => data += chunk);
    apiRes.on('end', () => {
      try {
        const parsed = JSON.parse(data);
        const docs = parsed.response?.docs || [];
        
        // Now for each document, we query its files to find a valid MP3 file
        const results = docs.map(doc => {
          const id = doc.identifier;
          return {
            id: id,
            title: doc.title || 'Unknown Title',
            artist: doc.creator || 'Unknown Artist',
            album: doc.album || 'Single',
            coverUrl: `https://archive.org/services/img/${id}`,
            // We point to our proxy stream endpoint, which fetches the primary MP3
            // In a real scenario, we can guess the MP3 filename or fetch the item details.
            // Let's resolve the actual files by querying Archive.org metadata API or guess it.
            // Actually, we can fetch metadata dynamically, but to be extremely fast and robust,
            // we can make a sub-request or provide a smart stream resolver.
            // Wait, we can fetch files listing: https://archive.org/metadata/{identifier}
            url: `http://localhost:5002/api/stream/resolve?id=${id}`
          };
        });
        res.json(results);
      } catch (err) {
        res.status(500).json({ error: 'Failed to parse search results', details: err.message });
      }
    });
  }).on('error', (err) => {
    res.status(500).json({ error: 'Failed to fetch from Archive.org', details: err.message });
  });
});

// Resolve and return direct stream info or proxy stream
app.get('/api/stream/resolve', (req, res) => {
  const { id } = req.query;
  if (!id) return res.status(400).json({ error: 'Missing identifier' });

  const metadataUrl = `https://archive.org/metadata/${id}`;
  https.get(metadataUrl, (apiRes) => {
    let data = '';
    apiRes.on('data', (chunk) => data += chunk);
    apiRes.on('end', () => {
      try {
        const parsed = JSON.parse(data);
        const files = parsed.files || [];
        // Find the first MP3 file
        const mp3File = files.find(f => f.name.endsWith('.mp3'));
        
        if (!mp3File) {
          return res.status(404).json({ error: 'No MP3 file found for this item' });
        }

        // Return a redirect to the stream proxy endpoint
        const streamUrl = `http://localhost:5002/api/stream?id=${id}&file=${encodeURIComponent(mp3File.name)}`;
        res.redirect(streamUrl);
      } catch (err) {
        res.status(500).json({ error: 'Failed to resolve files', details: err.message });
      }
    });
  }).on('error', (err) => {
    res.status(500).json({ error: 'Metadata query failed', details: err.message });
  });
});

// Stream proxy with range support (enables chunked buffering and scrubbing in audio player)
app.get('/api/stream', (req, res) => {
  const { id, file } = req.query;
  if (!id || !file) {
    return res.status(400).json({ error: 'Missing id or file parameter' });
  }

  const targetUrl = `https://archive.org/download/${id}/${encodeURIComponent(file)}`;

  const headers = {};
  if (req.headers.range) {
    headers['Range'] = req.headers.range;
  }

  const requestOptions = {
    headers: headers
  };

  https.get(targetUrl, requestOptions, (proxyRes) => {
    // If it's a redirect, follow it (Archive.org sometimes redirects to edge servers)
    if (proxyRes.statusCode === 301 || proxyRes.statusCode === 302) {
      https.get(proxyRes.headers.location, requestOptions, (redirectedRes) => {
        pipeStream(redirectedRes, res);
      });
    } else {
      pipeStream(proxyRes, res);
    }
  }).on('error', (err) => {
    res.status(500).json({ error: 'Streaming error', details: err.message });
  });
});

function pipeStream(sourceRes, targetRes) {
  // Pass headers back
  targetRes.writeHead(sourceRes.statusCode, {
    'Content-Type': sourceRes.headers['content-type'] || 'audio/mpeg',
    'Content-Length': sourceRes.headers['content-length'],
    'Content-Range': sourceRes.headers['content-range'],
    'Accept-Ranges': 'bytes',
    'Cache-Control': 'no-cache',
    'Access-Control-Allow-Origin': '*'
  });

  sourceRes.pipe(targetRes);
}

app.listen(PORT, () => {
  console.log(`Scraper & Streaming microservice running on port ${PORT}`);
});
