import { BadRequestException, Injectable } from '@nestjs/common';
import { API_ERRORS } from '../../common/copy/api-errors.copy.js';
import {
  Folder,
  MAX_FOLDER_DEPTH,
  type SystemFolder,
} from '../../database/entities/index.js';
import { toFolderDto, type FolderDto } from './dto/folder.dto.js';
import { FoldersRepository } from './folders.repository.js';

@Injectable()
export class FoldersService {
  constructor(private readonly folders: FoldersRepository) {}

  /**
   * The whole tree at once.
   *
   * A file manager needs the shape of the tree before it can draw a breadcrumb
   * or a move dialog, and an account's folder list is small — paging it would
   * cost a request per level and buy nothing.
   */
  async list(userId: string): Promise<FolderDto[]> {
    await this.folders.ensureSystemFolders(userId);

    const [folders, counts] = await Promise.all([
      this.folders.all(userId),
      this.folders.fileCounts(userId),
    ]);

    return folders.map((folder) =>
      toFolderDto(folder, counts.get(folder.id) ?? 0),
    );
  }

  async trashed(userId: string): Promise<FolderDto[]> {
    const folders = await this.folders.trashedRoots(userId);

    return folders.map((folder) => toFolderDto(folder));
  }

  /** The folder satsy files an incoming file of this kind into. */
  systemFolderId(userId: string, kind: SystemFolder): Promise<string | null> {
    return this.folders.systemFolderId(userId, kind);
  }

  async findOneOrFail(userId: string, id: string): Promise<Folder> {
    return this.folders.findOneOrFail(userId, { id });
  }

  async create(
    userId: string,
    input: { name: string; parentId?: string | null },
  ): Promise<FolderDto> {
    // Reserve built-in names before checking siblings, including Tools on a
    // brand-new account that has not opened the file manager yet.
    await this.folders.ensureSystemFolders(userId);
    const parentId = input.parentId ?? null;

    if (parentId) {
      await this.folders.findOneOrFail(userId, { id: parentId });
      await this.assertDepth(userId, parentId);
    }

    await this.assertNameFree(userId, parentId, input.name);

    const folder = await this.folders.create(userId, {
      name: input.name,
      parentId,
      systemKind: null,
    });

    return toFolderDto(folder, 0);
  }

  /**
   * Rename, move, or both. The four system folders refuse all of it: they are
   * where satsy puts things without asking, so their names and their places
   * are part of the contract rather than a preference.
   */
  async update(
    userId: string,
    id: string,
    patch: { name?: string; parentId?: string | null },
  ): Promise<FolderDto> {
    const folder = await this.folders.findOneOrFail(userId, { id });

    if (folder.systemKind) {
      throw new BadRequestException(API_ERRORS.systemFolderLocked);
    }

    const movingTo =
      patch.parentId === undefined ? folder.parentId : patch.parentId;
    const name = patch.name ?? folder.name;

    if (patch.parentId !== undefined && movingTo !== folder.parentId) {
      await this.assertMovable(userId, folder, movingTo);
    }

    if (name !== folder.name || movingTo !== folder.parentId) {
      await this.assertNameFree(userId, movingTo, name, folder.id);
    }

    await this.folders.update(
      userId,
      { id },
      { name, parentId: movingTo, updatedAt: new Date() },
    );

    const counts = await this.folders.fileCounts(userId);

    return toFolderDto(
      { ...folder, name, parentId: movingTo },
      counts.get(id) ?? 0,
    );
  }

  /** Into the trash, with everything inside it. */
  async trash(userId: string, id: string): Promise<void> {
    const folder = await this.folders.findOneOrFail(userId, { id });

    if (folder.systemKind) {
      throw new BadRequestException(API_ERRORS.systemFolderLocked);
    }

    const descendants = await this.folders.descendantIds(userId, id);

    await this.folders.trashSubtree(userId, id, descendants, new Date());
  }

  /**
   * Back out of the trash, subtree and path both.
   *
   * The ancestors come back first: restoring a folder into a parent that is
   * still deleted would put it somewhere nothing can navigate to, which reads
   * to the user as the restore having silently failed.
   */
  async restore(userId: string, id: string): Promise<void> {
    const folder = await this.folders.findOne(
      userId,
      { id },
      { withDeleted: true },
    );

    if (!folder?.deletedAt) return;

    const descendants = await this.folders.descendantIds(userId, id, true);

    await this.folders.restoreAncestors(userId, id);
    await this.folders.restoreSubtree(
      userId,
      id,
      descendants,
      folder.deletedAt,
    );
    await this.renameIfTaken(userId, { ...folder, deletedAt: null });
  }

  /** The path from the top down to a folder, for the breadcrumb. */
  async breadcrumb(userId: string, id: string): Promise<FolderDto[]> {
    const folder = await this.folders.findOneOrFail(userId, { id });
    const ancestors = await this.folders.ancestors(userId, id);

    return [...ancestors.reverse(), folder].map((entry) => toFolderDto(entry));
  }

  private async assertMovable(
    userId: string,
    folder: Folder,
    parentId: string | null,
  ): Promise<void> {
    if (parentId === null) return;

    if (parentId === folder.id) {
      throw new BadRequestException(API_ERRORS.folderIntoItself);
    }

    await this.folders.findOneOrFail(userId, { id: parentId });

    const descendants = await this.folders.descendantIds(userId, folder.id);

    if (descendants.includes(parentId)) {
      throw new BadRequestException(API_ERRORS.folderIntoItself);
    }

    // The subtree travels with the folder, so what has to fit under the new
    // parent is the whole of its height, not just the folder itself.
    const height = await this.heightOf(userId, folder.id, descendants);

    await this.assertDepth(userId, parentId, height);
  }

  private async heightOf(
    userId: string,
    folderId: string,
    descendants: string[],
  ): Promise<number> {
    if (descendants.length === 0) return 1;

    const depths = await Promise.all(
      descendants.map(async (id) => {
        const chain = await this.folders.ancestors(userId, id);
        const index = chain.findIndex((entry) => entry.id === folderId);

        return index === -1 ? 1 : index + 2;
      }),
    );

    return Math.max(1, ...depths);
  }

  private async assertDepth(
    userId: string,
    parentId: string,
    height = 1,
  ): Promise<void> {
    const chain = await this.folders.ancestors(userId, parentId);

    if (chain.length + 1 + height > MAX_FOLDER_DEPTH) {
      throw new BadRequestException(API_ERRORS.folderTooDeep(MAX_FOLDER_DEPTH));
    }
  }

  private async assertNameFree(
    userId: string,
    parentId: string | null,
    name: string,
    exceptId?: string,
  ): Promise<void> {
    if (await this.folders.siblingExists(userId, parentId, name, exceptId)) {
      throw new BadRequestException(API_ERRORS.folderNameTaken(name));
    }
  }

  /**
   * A restore is not allowed to fail because the name was reused while the
   * folder sat in the trash — getting the files back matters more than getting
   * the label back, so the label gives way.
   */
  private async renameIfTaken(userId: string, folder: Folder): Promise<void> {
    if (
      !(await this.folders.siblingExists(
        userId,
        folder.parentId,
        folder.name,
        folder.id,
      ))
    ) {
      return;
    }

    for (let suffix = 2; suffix < 100; suffix += 1) {
      const candidate = `${folder.name} (${suffix})`;

      if (
        !(await this.folders.siblingExists(
          userId,
          folder.parentId,
          candidate,
          folder.id,
        ))
      ) {
        await this.folders.update(
          userId,
          { id: folder.id },
          { name: candidate },
        );

        return;
      }
    }
  }
}
