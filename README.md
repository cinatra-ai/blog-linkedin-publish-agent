# Blog LinkedIn Publish Agent

Post a LinkedIn post that already exists in Cinatra, in the exact version you continued with, and get its address back on it. The run waits for Cinatra's review of that version, then for the publish confirmation, so declining posts nothing.

To use this agent, connect a LinkedIn account to your Cinatra workspace via the marketplace. Then trigger the agent with `linkedinArtifactId` (the post), `linkedinRepresentationRevisionId` (the version you continued with), `linkedinAccountId`, and the destination (`destinationType`, `member` or `organization`, plus `destinationId` and `destinationName`).

The run first asks which blog post the LinkedIn post announces. It lists your organisation's blog posts, each marked as published on WordPress or not published yet, and you pick one. The blog post must be published on WordPress first: if you pick one that is not, the run fails before the review and says why, and nothing is posted. The blog post is asked for only to check that it is published: the LinkedIn post goes out exactly as the review approved it, with nothing added. With no blog post to pick, the step tells you to write and publish one first. If the blog posts or the picked post cannot be read, the run fails with the reason and nothing is posted.

After the pick, the run stops twice. First, Cinatra reviews that version. Then the publish confirmation shows the post and its destination read-only. Only the version the review approved goes out: your version, or the new one a Regenerate made and you approved. If the review approves no version, the run fails before the post's words are read and says why. The agent writes and drafts nothing; change the words in the review.

After you publish, the agent writes the address onto the post as `linkedinPublishedUrl`. It also writes the platform's id (`linkedinPublishedExternalId`) and the published version (`linkedinPublishedRevisionId`). It returns `linkedinPostUrl`, `linkedinPostExternalId` and `approved`, and creates no new document.

If the version comes back cut short, nothing is posted. If you decline, nothing is published. If the publish fails, the agent returns an empty `linkedinPostUrl` with a one-line `summary`, and writes nothing onto the post.

## Works with

- LinkedIn

## Capabilities

- Post the exact version of a LinkedIn post you continued with
- Open Cinatra's review of the version it will post
- Wait for one person's answer before anything goes out
- Ask which blog post it announces, and post only once that blog post is published on WordPress
- Write the post's address back onto it
