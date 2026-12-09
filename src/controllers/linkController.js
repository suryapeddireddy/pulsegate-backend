import { randomUUID } from "node:crypto";
import { z } from "zod";
import { prisma } from "../config/db.js";
import { encodeBase62 } from "../utils/base62.js";
import { HttpError } from "../utils/httpError.js";

const createLinkSchema = z.object({
  originalUrl: z.url().refine((value) => {
    const protocol = new URL(value).protocol;
    return protocol === "http:" || protocol === "https:";
  }, "URL must use http or https"),
  customAlias: z.string().regex(/^[A-Za-z0-9_-]{3,32}$/).optional(),
  expiresAt: z.iso.datetime().optional(),
}).strict();

function serializeLink(link) {
  return { ...link, id: link.id.toString() };
}

export async function createLink(req, res, next) {
  const parsed = createLinkSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid link request", details: parsed.error.issues });
    return;
  }

  try {
    const { originalUrl, customAlias, expiresAt } = parsed.data;
    const link = await prisma.$transaction(async (transaction) => {
      const created = await transaction.shortLink.create({
        data: {
          code: customAlias ?? `pending-${randomUUID()}`,
          originalUrl,
          expiresAt: expiresAt ? new Date(expiresAt) : null,
        },
      });

      return customAlias
        ? created
        : transaction.shortLink.update({
          where: { id: created.id },
          data: { code: encodeBase62(created.id) },
        });
    }, { maxWait: 10000, timeout: 15000 });

    const baseUrl = process.env.BASE_URL ?? `${req.protocol}://${req.get("host")}`;
    res.status(201).json({
      link: serializeLink(link),
      shortUrl: new URL(`/${encodeURIComponent(link.code)}`, baseUrl).toString(),
    });
  } catch (error) {
    next(error);
  }
}

export async function getLinkStats(req, res, next) {
  try {
    const link = await prisma.shortLink.findUnique({
      where: { code: req.params.code },
      include: {
        clickEvents: {
          orderBy: { clickedAt: "desc" },
          take: 20,
        },
      },
    });

    if (!link) {
      throw new HttpError(404, "Link not found");
    }

    const { clickEvents, ...metadata } = link;
    res.json({
      link: serializeLink(metadata),
      totalClicks: link.totalClicks,
      recentClicks: clickEvents.map((click) => ({
        ...click,
        id: click.id.toString(),
        linkId: click.linkId.toString(),
      })),
    });
  } catch (error) {
    next(error);
  }
}

export async function deactivateLink(req, res, next) {
  try {
    const result = await prisma.shortLink.updateMany({
      where: { code: req.params.code },
      data: { isActive: false },
    });

    if (result.count === 0) {
      throw new HttpError(404, "Link not found");
    }

    const link = await prisma.shortLink.findUniqueOrThrow({
      where: { code: req.params.code },
    });
    res.json({ link: serializeLink(link) });
  } catch (error) {
    next(error);
  }
}

export async function redirectLink(req, res, next) {
  try {
    const now = new Date();
    const destination = await prisma.$transaction(async (transaction) => {
      const link = await transaction.shortLink.findUnique({
        where: { code: req.params.code },
        select: { id: true, originalUrl: true },
      });

      if (!link) {
        throw new HttpError(404, "Link not found");
      }

      const updated = await transaction.shortLink.updateMany({
        where: {
          id: link.id,
          isActive: true,
          OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
        },
        data: { totalClicks: { increment: 1 } },
      });

      if (updated.count === 0) {
        throw new HttpError(404, "Link is inactive or expired");
      }

      await transaction.clickEvent.create({
        data: {
          linkId: link.id,
          ipAddress: req.ip,
          userAgent: req.get("user-agent"),
          referrer: req.get("referer"),
        },
      });

      return link.originalUrl;
    }, { maxWait: 10000, timeout: 15000 });

    res.redirect(302, destination);
  } catch (error) {
    next(error);
  }
}
