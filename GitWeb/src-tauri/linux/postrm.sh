#!/bin/sh
# Only on removal: an upgrade keeps the link postinst made.
if [ "$1" = remove ] || [ "$1" = purge ]; then
  if [ "$(readlink /usr/bin/gitloom)" = Gitloom ]; then
    rm -f /usr/bin/gitloom
  fi
fi
