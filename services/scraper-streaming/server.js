import express from 'express';
import cors from 'cors';

const app = express();
const PORT = process.env.PORT || 5002;

app.use(cors());
app.use(express.json());

async function searchYouTube(query) {
  // Append "official music video" to prioritize official releases and ensure we find actual music videos
  const searchUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(query + " official music video")}`;
  
  try {
    const response = await fetch(searchUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept-Language': 'en-US,en;q=0.9'
      }
    });
    
    if (!response.ok) {
      throw new Error(`YouTube request failed with status ${response.status}`);
    }
    
    const html = await response.text();
    const regex = /var ytInitialData = ({.*?});<\/script>/;
    const match = html.match(regex);
    
    if (!match) {
      console.warn("Could not find ytInitialData in response");
      return [];
    }
    
    const data = JSON.parse(match[1]);
    
    // Drill down into search results
    const sectionList = data.contents?.twoColumnSearchResultsRenderer?.primaryContents?.sectionListRenderer;
    if (!sectionList || !sectionList.contents) return [];
    
    const itemSection = sectionList.contents.find(c => c.itemSectionRenderer);
    if (!itemSection || !itemSection.itemSectionRenderer.contents) return [];
    
    const contents = itemSection.itemSectionRenderer.contents;
    const videos = [];
    
    for (const item of contents) {
      if (item.videoRenderer) {
        const v = item.videoRenderer;
        const videoId = v.videoId;
        if (!videoId) continue;
        
        const title = v.title?.runs?.[0]?.text || 'Unknown Title';
        const lowerTitle = title.toLowerCase();
        
        // Filter out non-music content, interviews, reactions, reviews, and podcasts
        const blacklist = ['interview', 'reaction', 'review', 'podcast', 'reaction video', 'talk show', 'behind the scenes', 'making of', 'tutorial', 'cover by', 'live stream'];
        if (blacklist.some(word => lowerTitle.includes(word))) {
          continue;
        }
        
        // Skip very long videos (over 10 minutes) to avoid full album compilations
        if (v.lengthText?.simpleText) {
          const parts = v.lengthText.simpleText.split(':');
          if (parts.length > 2 || (parts.length === 2 && parseInt(parts[0]) > 10)) {
            continue;
          }
        }

        const artist = v.ownerText?.runs?.[0]?.text || 'Unknown Artist';
        const durationText = v.lengthText?.simpleText || '3:30';
        
        // Use high-resolution YouTube cover artwork
        const coverUrl = `https://img.youtube.com/vi/${videoId}/0.jpg`;
        
        videos.push({
          id: videoId,
          title: title.replace(/(\(Official.*?\)|\[Official.*?\]|Official Video|Official Music Video|Music Video|Official Audio|Lyric Video)/gi, '').trim(),
          artist: artist.replace(/ - Topic$/g, '').trim(),
          album: "Single",
          coverUrl: coverUrl,
          url: `https://www.youtube.com/watch?v=${videoId}`,
          duration: durationText
        });
      }
    }
    
    return videos;
  } catch (err) {
    console.error("Failed to fetch/parse YouTube search page:", err);
    return [];
  }
}

// Search endpoint mapping YouTube search
app.get('/api/search', async (req, res) => {
  const query = req.query.q || '';
  if (!query) {
    return res.json([]);
  }
  
  const results = await searchYouTube(query);
  res.json(results);
});

// Keep resolve and stream routes for backward compatibility if needed
app.get('/api/stream/resolve', (req, res) => {
  res.json({ message: "Legacy endpoint. Frontend now plays YouTube streams directly via iframe." });
});

app.get('/api/stream', (req, res) => {
  res.json({ message: "Legacy endpoint. Frontend now plays YouTube streams directly via iframe." });
});

app.listen(PORT, () => {
  console.log(`Scraper & Streaming microservice running on port ${PORT}`);
});
