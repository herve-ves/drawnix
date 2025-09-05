import { useBoard } from '@plait-board/react-board';
import classNames from 'classnames';
import {
  ATTACHED_ELEMENT_CLASS_NAME,
  BoardTransforms,
  PlaitBoard,
  ThemeColorMode,
} from '@plait/core';
import { Island } from '../island';
import { useI18n } from '../../i18n';
import { Popover, PopoverContent, PopoverTrigger } from '../popover/popover';
import Menu from '../menu/menu';
import MenuItem from '../menu/menu-item';
import { useMemo, useState } from 'react';

export const ThemeToolbar = () => {
  const board = useBoard();
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const container = PlaitBoard.getBoardContainer(board);

  const currentLabel = useMemo(() => {
    const mode = board.theme?.themeColorMode ?? ThemeColorMode.default;
    switch (mode) {
      case ThemeColorMode.colorful:
        return t('theme.colorful');
      case ThemeColorMode.soft:
        return t('theme.soft');
      case ThemeColorMode.retro:
        return t('theme.retro');
      case ThemeColorMode.dark:
        return t('theme.dark');
      case ThemeColorMode.starry:
        return t('theme.starry');
      case ThemeColorMode.default:
      default:
        return t('theme.default');
    }
  }, [board.theme?.themeColorMode, t]);

  const selectTheme = (mode: ThemeColorMode) => {
    BoardTransforms.updateThemeColor(board, mode);
    setOpen(false);
  };

  return (
    <Island
      padding={1}
      className={classNames('theme-toolbar', ATTACHED_ELEMENT_CLASS_NAME)}
    >
      <Popover
        sideOffset={16}
        open={open}
        onOpenChange={setOpen}
        placement="bottom"
      >
        <PopoverTrigger asChild>
          <div
            className={classNames('theme-menu-trigger', { active: open })}
            title={currentLabel}
            aria-label={currentLabel}
            onPointerUp={() => setOpen(!open)}
          >
            {currentLabel}
          </div>
        </PopoverTrigger>
        <PopoverContent container={container}>
          <Menu className="theme-menu" onSelect={() => setOpen(false)}>
            <MenuItem selected={board.theme?.themeColorMode === ThemeColorMode.default} onSelect={() => selectTheme(ThemeColorMode.default)}>
              {t('theme.default')}
            </MenuItem>
            <MenuItem selected={board.theme?.themeColorMode === ThemeColorMode.colorful} onSelect={() => selectTheme(ThemeColorMode.colorful)}>
              {t('theme.colorful')}
            </MenuItem>
            <MenuItem selected={board.theme?.themeColorMode === ThemeColorMode.soft} onSelect={() => selectTheme(ThemeColorMode.soft)}>
              {t('theme.soft')}
            </MenuItem>
            <MenuItem selected={board.theme?.themeColorMode === ThemeColorMode.retro} onSelect={() => selectTheme(ThemeColorMode.retro)}>
              {t('theme.retro')}
            </MenuItem>
            <MenuItem selected={board.theme?.themeColorMode === ThemeColorMode.dark} onSelect={() => selectTheme(ThemeColorMode.dark)}>
              {t('theme.dark')}
            </MenuItem>
            <MenuItem selected={board.theme?.themeColorMode === ThemeColorMode.starry} onSelect={() => selectTheme(ThemeColorMode.starry)}>
              {t('theme.starry')}
            </MenuItem>
          </Menu>
        </PopoverContent>
      </Popover>
    </Island>
  );
};
