# Blog LinkedIn Publish Agent

Posts a LinkedIn post that already exists in Cinatra, in the exact version you continued with, and writes its address onto the post and the blog post it announces. The run waits for Cinatra's review of that version and then for the publish confirmation, so declining posts nothing.

Start it with `linkedinArtifactId` (the post), `linkedinRepresentationRevisionId` (the version you continued with), `linkedinAccountId`, and the destination: `destinationType` (`member` or `organization`), `destinationId` and `destinationName`. A connected LinkedIn account is required.

The run first lists your organisation's blog posts, each marked as published on WordPress or not, and asks which one the LinkedIn post announces. The blog post must be published on WordPress first. A blog post gets one LinkedIn post. If you pick one that is not on WordPress, or that already has a LinkedIn post, the run fails before the review and says why, and nothing is posted. The blog post is only checked for its published address: the LinkedIn post goes out exactly as the review approved it, with nothing added. If there is no blog post to pick, or the blog posts cannot be read, the run stops and nothing is posted.

After the pick, the run stops twice: Cinatra's review of that version, then the publish confirmation, which shows the post and its destination read-only. Only the version the review approved goes out: yours, or the new one a Regenerate made. The agent drafts nothing; change the words in the review.

After publishing, the agent writes `linkedinPublishedUrl`, `linkedinPublishedExternalId` and `linkedinPublishedRevisionId` onto the post and the blog post. It returns `linkedinPostUrl`, `linkedinPostExternalId`, `approved`, `addressWritten` and `summary`, and creates no new document. If the text comes back cut short, nothing is posted. If the publish fails, nothing is written. If a run posted but could not write the address onto the post, a new run with the same post and version writes it from the blog post and posts nothing.

## Works with

- LinkedIn

## Capabilities

- Post the exact LinkedIn post version you continued with
- Open Cinatra's review and wait for one person's answer before anything goes out
- Ask which blog post is announced, and refuse until it is published on WordPress
- Refuse a second LinkedIn post for the same blog post
- Write the post's address back onto it
