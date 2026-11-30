import { BadRequestException } from '@nestjs/common';
import type { Request } from 'express';
import { extname } from 'node:path';

export const CANTIDAD_MAXIMA_ARCHIVOS_TRAMITE = 20;

export const filtrarArchivoTramite = (
  _request: Request,
  file: Express.Multer.File,
  callback: (error: Error | null, aceptar: boolean) => void,
): void => {
  const extension = extname(file.originalname).toLowerCase();
  if (extension !== '.pdf' || file.mimetype.toLowerCase() !== 'application/pdf') {
    callback(
      new BadRequestException(
        'Formato no permitido. Solo se permiten archivos PDF.',
      ),
      false,
    );
    return;
  }

  callback(null, true);
};
