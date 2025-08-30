// /api/youtube-metadata
app.post('/api/youtube-metadata', async (req, res) => {
  try {
    const { videoId } = req.body;
    const API_KEY = process.env.YOUTUBE_API_KEY; // From environment variable

    const response = await fetch(
      `https://www.googleapis.com/youtube/v3/videos?id=${videoId}&key=${API_KEY}&part=snippet`
    );

    const data = await response.json();

    if (data.items.length === 0) {
      return res.status(404).json({ error: 'Video not found' });
    }

    const video = data.items[0].snippet;
    res.json({
      title: video.title,
      description: video.description,
      publishedAt: video.publishedAt
    });

  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch video data' });
  }
});