package com.lorebook.api.projects.web;

import com.lorebook.api.projects.application.ContentUnavailable;
import com.lorebook.api.projects.domain.ContentValidation.InvalidContent;
import com.lorebook.api.sync.web.SyncController;
import org.springframework.http.HttpStatus;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;

@RestControllerAdvice(assignableTypes = {ProjectController.class, ChapterController.class, SyncController.class})
class ContentErrors {

    @ExceptionHandler(InvalidContent.class)
    @ResponseStatus(HttpStatus.BAD_REQUEST)
    ErrorBody invalid(InvalidContent error) {
        return new ErrorBody(error.getMessage());
    }

    @ExceptionHandler({HttpMessageNotReadableException.class, MethodArgumentTypeMismatchException.class})
    @ResponseStatus(HttpStatus.BAD_REQUEST)
    ErrorBody malformed() {
        return new ErrorBody("Confira os dados enviados.");
    }

    @ExceptionHandler(ContentUnavailable.class)
    @ResponseStatus(HttpStatus.NOT_FOUND)
    ErrorBody unavailable(ContentUnavailable error) {
        return new ErrorBody(error.getMessage());
    }

    record ErrorBody(String message) {
    }
}
